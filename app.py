"""本机衣橱：衣服清单、收纳空间、按季节和体积规划位置。"""

from __future__ import annotations

import json
import math
import sqlite3
import sys
import threading
import traceback
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "data" / "closet.db"
STATIC = ROOT / "static"
SEASONS = ("春", "夏", "秋", "冬")
SEASON_WORD = {"春": "春天", "夏": "夏天", "秋": "秋天", "冬": "冬天"}
DEFAULT_CATEGORIES = (
    ("上装", 30.0, 25.0, 2.5, 45.0, 3.0, 70.0),
    ("下装", 34.0, 28.0, 3.0, 40.0, 3.0, 100.0),
)
STORES = ("fold", "hang")
ROLES = ("in_season", "off_season", "any")
KINDS = ("stack", "hang")

_lock = threading.Lock()
_conn: sqlite3.Connection | None = None


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def now_text() -> str:
    return datetime.now().replace(microsecond=0).isoformat(sep=" ")


def auto_season(month: int | None = None) -> str:
    month = datetime.now().month if month is None else month
    if month in (3, 4, 5):
        return "春"
    if month in (6, 7, 8):
        return "夏"
    if month in (9, 10, 11):
        return "秋"
    return "冬"


def read_field(item, key, default=None):
    if key in item.keys():
        value = item[key]
        return default if value is None else value
    return default


def fold_volume(item: dict) -> float:
    return float(item["fold_length"]) * float(item["fold_width"]) * float(item["fold_thickness"])


def hang_volume(item: dict) -> float:
    return float(item["hang_length"]) * float(item["hang_width"]) * float(item["hang_thickness"])


def item_volume(item: dict) -> float:
    if read_field(item, "store") == "hang":
        return hang_volume(item)
    return fold_volume(item)


def space_capacity(space: dict) -> float:
    dims = (
        space.get("length_cm"),
        space.get("width_cm"),
        space.get("height_cm"),
        space.get("fill_ratio"),
    )
    if any(value is None for value in dims):
        return 0.0
    return float(dims[0]) * float(dims[1]) * float(dims[2]) * float(dims[3])


def item_need(item: dict, space: dict) -> float:
    return item_volume(item)


def store_matches(item: dict, space: dict) -> bool:
    if read_field(item, "store") == "hang":
        return space["kind"] == "hang"
    return space["kind"] == "stack"


def format_liters(liters: float) -> str:
    rounded = round(float(liters) + 1e-9, 1)
    if float(rounded).is_integer():
        return str(int(rounded))
    return f"{rounded:.1f}"


def shortage_message(space: dict, remaining: float, need: float) -> str:
    name = space["name"]
    if remaining <= 1e-6:
        return f"{name} 已满"
    lack_l = (need - remaining) / 1000
    return f"{name} 还差约 {format_liters(lack_l)} 升"


def category_season_match(item: dict, space: dict) -> bool:
    if item["category"] not in space["categories"]:
        return False
    return bool(set(item["seasons"]) & set(space["seasons"]))


def role_rank(item: dict, space: dict, current_season: str):
    """当季先用当季常穿，换季先用换季收纳。不限排在后面。对面的角色不参与。"""
    in_season = current_season in item["seasons"]
    prefer = {"in_season": 0, "any": 1} if in_season else {"off_season": 0, "any": 1}
    if space["role"] not in prefer:
        return None
    return (prefer[space["role"]], space.get("sort_order") or 0, space["id"])


def plan_closet(clothes: list[dict], spaces: list[dict], current_season: str) -> dict:
    spaces = sorted(spaces, key=lambda space: (space.get("sort_order") or 0, space["id"]))
    space_by_id = {space["id"]: space for space in spaces}
    remaining = {space["id"]: space_capacity(space) for space in spaces}
    locked = [
        item
        for item in clothes
        if item.get("placement_locked") and item.get("space_id") in space_by_id
    ]
    locked_ids = {item["id"] for item in locked}
    unlocked = [item for item in clothes if item["id"] not in locked_ids]
    unlocked.sort(key=lambda item: (-item_volume(item), item["code"]))

    results = []
    for item in locked:
        space = space_by_id[item["space_id"]]
        remaining[space["id"]] -= item_need(item, space)
        results.append(_plan_row(item, space, "kept", "位置已锁定，保持不动", current_season))

    for item in unlocked:
        season_matched = [space for space in spaces if category_season_match(item, space)]
        matched = [space for space in season_matched if store_matches(item, space)]
        candidates = [space for space in matched if role_rank(item, space, current_season) is not None]
        candidates.sort(key=lambda space: role_rank(item, space, current_season))
        placed = None
        closest = None
        for space in candidates:
            need = item_need(item, space)
            left = remaining[space["id"]]
            if left + 1e-6 >= need:
                remaining[space["id"]] = left - need
                placed = space
                break
            lack = need - left
            if closest is None or lack < closest[0] - 1e-9:
                closest = (lack, space, left, need)
        if placed is not None:
            results.append(_plan_row(item, placed, "placed", "", current_season))
            continue
        results.append(
            _plan_row(item, None, "unplaced", _unplaced_reason(item, spaces, season_matched, matched, candidates, closest, current_season), current_season)
        )

    results.sort(key=lambda row: ({"unplaced": 0, "placed": 1, "kept": 2}[row["status"]], row["space_name"], row["code"]))
    space_views = []
    for space in spaces:
        capacity = space_capacity(space)
        space_views.append(
            {
                "id": space["id"],
                "name": space["name"],
                "kind": space["kind"],
                "role": space["role"],
                "sort_order": space.get("sort_order") or 0,
                "capacity": capacity,
                "unit": "cm3",
            }
        )
    return {"items": results, "spaces": space_views}


def _unplaced_reason(item, spaces, season_matched, matched, candidates, closest, current_season: str) -> str:
    if not spaces:
        return "还没有可用的空间"
    if not season_matched:
        return "没有收这类季节和类别的空间"
    if not matched:
        if read_field(item, "store") == "hang":
            return "这件是挂起的，只放悬挂空间"
        return "这件是折叠的，只放叠放空间"
    if not candidates:
        if current_season in item["seasons"]:
            return "没有当季常穿的空间能收它，这次不放进换季收纳"
        return "没有换季收纳能收它，这次不放进当季常穿"
    _lack, space, left, need = closest
    return shortage_message(space, left, need)


def _plan_row(item: dict, space: dict | None, status: str, reason: str, current_season: str) -> dict:
    space_id = space["id"] if space else None
    return {
        "id": item["id"],
        "code": item["code"],
        "name": item["name"],
        "category": item["category"],
        "color": item.get("color") or "",
        "brand": item.get("brand") or "",
        "seasons": list(item["seasons"]),
        "in_season": current_season in item["seasons"],
        "locked": status == "kept",
        "store": "hang" if read_field(item, "store") == "hang" else "fold",
        "volume_cm3": item_volume(item),
        "suggested_space_id": space_id,
        "space_id": space_id,
        "space_name": space["name"] if space else "",
        "status": status,
        "reason": reason,
        "placement_locked": status == "kept",
    }


def connection() -> sqlite3.Connection:
    global _conn
    if _conn is None:
        DB_PATH.parent.mkdir(parents=True, exist_ok=True)
        _conn = sqlite3.connect(DB_PATH, check_same_thread=False)
        _conn.row_factory = sqlite3.Row
        _conn.execute("PRAGMA foreign_keys = ON")
        _conn.execute("PRAGMA busy_timeout = 3000")
        init_db(_conn)
        _conn.commit()
    return _conn


def with_db(fn):
    with _lock:
        conn = connection()
        try:
            result = fn(conn)
            conn.commit()
            return result
        except Exception:
            conn.rollback()
            raise


def init_db(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS categories (
            name TEXT PRIMARY KEY,
            fold_length REAL NOT NULL,
            fold_width REAL NOT NULL,
            fold_thickness REAL NOT NULL,
            hang_length REAL NOT NULL DEFAULT 45,
            hang_width REAL NOT NULL DEFAULT 3,
            hang_thickness REAL NOT NULL DEFAULT 70,
            hang_slots INTEGER NOT NULL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS spaces (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            kind TEXT NOT NULL,
            length_cm REAL,
            width_cm REAL,
            height_cm REAL,
            hang_capacity INTEGER,
            fill_ratio REAL NOT NULL DEFAULT 0.7,
            seasons TEXT NOT NULL,
            categories TEXT NOT NULL,
            role TEXT NOT NULL,
            sort_order INTEGER NOT NULL DEFAULT 0,
            note TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS clothes (
            id INTEGER PRIMARY KEY,
            code TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            seasons TEXT NOT NULL,
            purchase_date TEXT,
            purchase_price REAL,
            brand TEXT NOT NULL DEFAULT '',
            color TEXT NOT NULL DEFAULT '',
            description TEXT NOT NULL DEFAULT '',
            fold_length REAL NOT NULL,
            fold_width REAL NOT NULL,
            fold_thickness REAL NOT NULL,
            hang_length REAL NOT NULL DEFAULT 45,
            hang_width REAL NOT NULL DEFAULT 3,
            hang_thickness REAL NOT NULL DEFAULT 70,
            store TEXT NOT NULL DEFAULT 'fold',
            hang_slots INTEGER NOT NULL,
            space_id INTEGER,
            placement_locked INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (space_id) REFERENCES spaces(id)
        );
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        """
    )
    ensure_column(conn, "categories", "hang_length", "REAL NOT NULL DEFAULT 45")
    ensure_column(conn, "categories", "hang_width", "REAL NOT NULL DEFAULT 3")
    ensure_column(conn, "categories", "hang_thickness", "REAL NOT NULL DEFAULT 70")
    ensure_column(conn, "clothes", "hang_length", "REAL NOT NULL DEFAULT 45")
    ensure_column(conn, "clothes", "hang_width", "REAL NOT NULL DEFAULT 3")
    ensure_column(conn, "clothes", "hang_thickness", "REAL NOT NULL DEFAULT 70")
    ensure_column(conn, "clothes", "store", "TEXT NOT NULL DEFAULT 'fold'")
    conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES ('next_code', '1')")
    conn.execute("INSERT OR IGNORE INTO settings(key, value) VALUES ('manual_season', '')")
    stamp = now_text()
    for name, length, width, thick, hang_length, hang_width, hang_thickness in DEFAULT_CATEGORIES:
        conn.execute(
            """
            INSERT OR IGNORE INTO categories(
                name, fold_length, fold_width, fold_thickness,
                hang_length, hang_width, hang_thickness, hang_slots, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (name, length, width, thick, hang_length, hang_width, hang_thickness, stamp),
        )
    conn.execute(
        """
        UPDATE categories
        SET hang_length = 40, hang_width = 3, hang_thickness = 100
        WHERE name = '下装' AND hang_length = 45 AND hang_width = 3 AND hang_thickness = 70
        """
    )


def ensure_column(conn: sqlite3.Connection, table: str, name: str, ddl: str) -> None:
    have = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
    if name not in have:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")


def setting(conn: sqlite3.Connection, key: str, default: str = "") -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return default if row is None else row["value"]


def effective_season(conn: sqlite3.Connection) -> tuple[str, str]:
    manual = setting(conn, "manual_season", "")
    if manual in SEASONS:
        return manual, "manual"
    return auto_season(), "auto"


def parse_name(value, label: str, limit: int = 40) -> str:
    if not isinstance(value, str):
        raise ApiError(f"请填写{label}")
    text = value.strip()
    if not text:
        raise ApiError(f"请填写{label}")
    if len(text) > limit:
        raise ApiError(f"{label}太长了")
    if any(ord(ch) < 32 for ch in text):
        raise ApiError(f"{label}里不能换行")
    return text


def parse_optional_text(value, label: str, limit: int) -> str:
    if value is None:
        return ""
    if not isinstance(value, str):
        raise ApiError(f"{label}不正确")
    text = value.strip()
    if len(text) > limit:
        raise ApiError(f"{label}太长了")
    return text


def parse_positive(value, label: str) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ApiError(f"请填写{label}")
    if not math.isfinite(number) or number <= 0:
        raise ApiError(f"{label}要大于 0")
    return number


def parse_optional_positive(value, label: str):
    if value is None or value == "":
        return None
    return parse_positive(value, label)


def parse_slots(value, label: str) -> int:
    if isinstance(value, bool) or isinstance(value, float) and not value.is_integer():
        raise ApiError(f"{label}要是整数")
    if isinstance(value, str) and ("." in value or not value.strip().lstrip("-").isdigit()):
        raise ApiError(f"{label}要是整数")
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ApiError(f"{label}要是整数")
    if number < 1:
        raise ApiError(f"{label}至少是 1")
    if number > 999:
        raise ApiError(f"{label}太大了")
    return number


def parse_optional_slots(value, label: str):
    if value is None or value == "":
        return None
    return parse_slots(value, label)


def parse_price(value):
    if value is None or value == "":
        return None
    try:
        price = round(float(value), 2)
    except (TypeError, ValueError):
        raise ApiError("购入价格要填数字")
    if not math.isfinite(price) or price < 0:
        raise ApiError("购入价格不能是负数")
    if price > 10_000_000:
        raise ApiError("购入价格太大了")
    return price


def parse_date(value):
    if value is None or value == "":
        return None
    if not isinstance(value, str):
        raise ApiError("购入日期不正确")
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise ApiError("购入日期要写成 2024-01-31 这样")
    return value


def parse_ratio(value) -> float:
    if value is None or value == "":
        return 0.7
    try:
        number = float(value)
    except (TypeError, ValueError):
        raise ApiError("能用上的比例要是数字")
    if not math.isfinite(number) or number < 0.05 or number > 1:
        raise ApiError("能用上的比例要在 0.05 和 1 之间")
    return number


def parse_sort(value) -> int:
    if value is None or value == "":
        return 0
    if isinstance(value, bool) or isinstance(value, float) and not float(value).is_integer():
        raise ApiError("先后要填整数")
    if isinstance(value, str) and ("." in value or not value.strip().lstrip("-").isdigit()):
        raise ApiError("先后要填整数")
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ApiError("先后要填整数")
    if abs(number) > 9999:
        raise ApiError("先后的数字太大了")
    return number


def normalize_seasons(values) -> list[str]:
    if not isinstance(values, list) or not values:
        raise ApiError("请至少选一个季节")
    unknown = [item for item in values if item not in SEASONS]
    if unknown:
        raise ApiError("季节只能是春、夏、秋、冬")
    return [season for season in SEASONS if season in values]


def normalize_categories(values, conn: sqlite3.Connection) -> list[str]:
    if not isinstance(values, list) or not values:
        raise ApiError("请至少选一个类别")
    known = [row["name"] for row in conn.execute("SELECT name FROM categories ORDER BY rowid")]
    picked = []
    for name in known:
        if name in values:
            picked.append(name)
    if len(picked) != len(set(values)):
        raise ApiError("没有这个类别")
    if not picked:
        raise ApiError("请至少选一个类别")
    return picked


def cloth_from_row(row: sqlite3.Row, current: str) -> dict:
    seasons = json.loads(row["seasons"])
    price = row["purchase_price"]
    return {
        "id": row["id"],
        "code": row["code"],
        "name": row["name"],
        "category": row["category"],
        "seasons": seasons,
        "purchase_date": row["purchase_date"] or "",
        "purchase_price": None if price is None else price,
        "brand": row["brand"],
        "color": row["color"],
        "description": row["description"],
        "fold_length": row["fold_length"],
        "fold_width": row["fold_width"],
        "fold_thickness": row["fold_thickness"],
        "hang_length": row["hang_length"],
        "hang_width": row["hang_width"],
        "hang_thickness": row["hang_thickness"],
        "store": "hang" if row["store"] == "hang" else "fold",
        "space_id": row["space_id"],
        "space_name": row["space_name"] if "space_name" in row.keys() else "",
        "placement_locked": bool(row["placement_locked"]),
        "fold_volume_cm3": fold_volume(row),
        "hang_volume_cm3": hang_volume(row),
        "volume_cm3": item_volume(row),
        "in_season": current in seasons,
    }


def fetch_clothes(conn: sqlite3.Connection, filters: dict | None = None) -> list[dict]:
    current, _mode = effective_season(conn)
    rows = conn.execute(
        """
        SELECT c.*, s.name AS space_name
        FROM clothes c
        LEFT JOIN spaces s ON s.id = c.space_id
        ORDER BY c.id
        """
    ).fetchall()
    items = [cloth_from_row(row, current) for row in rows]
    if not filters:
        return items
    return [item for item in items if clothes_match(item, filters)]


def clothes_match(item: dict, filters: dict) -> bool:
    category = filters.get("category") or ""
    if category and item["category"] != category:
        return False
    season = filters.get("season") or ""
    if season and season not in item["seasons"]:
        return False
    space = filters.get("space") or ""
    if space == "none" and item["space_id"] is not None:
        return False
    if space and space != "none" and str(item["space_id"]) != str(space):
        return False
    query = (filters.get("q") or "").strip()
    if query:
        hay = " ".join(
            [item["code"], item["name"], item["brand"], item["color"], item["description"]]
        ).casefold()
        for token in query.split():
            if token.casefold() not in hay:
                return False
    return True


def space_from_row(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "kind": row["kind"],
        "length_cm": row["length_cm"],
        "width_cm": row["width_cm"],
        "height_cm": row["height_cm"],
        "hang_capacity": row["hang_capacity"],
        "fill_ratio": row["fill_ratio"],
        "seasons": json.loads(row["seasons"]),
        "categories": json.loads(row["categories"]),
        "role": row["role"],
        "sort_order": row["sort_order"],
        "note": row["note"],
    }


def fetch_spaces(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute("SELECT * FROM spaces ORDER BY sort_order, id").fetchall()
    spaces = []
    for row in rows:
        space = space_from_row(row)
        clothes = conn.execute(
            """
            SELECT *
            FROM clothes
            WHERE space_id = ?
            ORDER BY code
            """,
            (space["id"],),
        ).fetchall()
        used = 0.0
        briefs = []
        for cloth in clothes:
            used += item_need(cloth, space)
            briefs.append(
                {
                    "id": cloth["id"],
                    "code": cloth["code"],
                    "name": cloth["name"],
                    "color": cloth["color"],
                    "category": cloth["category"],
                    "brand": cloth["brand"],
                    "placement_locked": bool(cloth["placement_locked"]),
                }
            )
        space["used"] = used
        space["capacity"] = space_capacity(space)
        space["unit"] = "slot" if space["kind"] == "hang" else "cm3"
        space["clothes"] = briefs
        spaces.append(space)
    return spaces


def fetch_categories(conn: sqlite3.Connection) -> list[dict]:
    rows = conn.execute(
        "SELECT name, fold_length, fold_width, fold_thickness, hang_length, hang_width, hang_thickness FROM categories ORDER BY rowid"
    ).fetchall()
    return [dict(row) for row in rows]


def settings_payload(conn: sqlite3.Connection) -> dict:
    current, mode = effective_season(conn)
    manual = setting(conn, "manual_season", "")
    return {
        "current_season": current,
        "season_mode": mode,
        "manual_season": manual if manual in SEASONS else "",
    }


def summary_payload(conn: sqlite3.Connection) -> dict:
    clothes = fetch_clothes(conn)
    categories = fetch_categories(conn)
    counts = {item["name"]: 0 for item in categories}
    priced = []
    in_season = 0
    unplaced = 0
    for item in clothes:
        counts[item["category"]] = counts.get(item["category"], 0) + 1
        if item["purchase_price"] is not None:
            priced.append(item["purchase_price"])
        if item["in_season"]:
            in_season += 1
        if item["space_id"] is None:
            unplaced += 1
    ordered = []
    seen = set()
    for category in categories:
        name = category["name"]
        seen.add(name)
        count = counts.get(name, 0)
        if count or name in ("上装", "下装"):
            ordered.append({"name": name, "count": count})
    for name, count in counts.items():
        if name not in seen and count:
            ordered.append({"name": name, "count": count})
    current, mode = effective_season(conn)
    return {
        "total": len(clothes),
        "categories": ordered,
        "in_season": in_season,
        "off_season": len(clothes) - in_season,
        "unplaced": unplaced,
        "total_price": round(sum(priced), 2) if priced else 0,
        "priced_count": len(priced),
        "current_season": current,
        "season_mode": mode,
    }


def alloc_code(conn: sqlite3.Connection) -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = 'next_code'").fetchone()
    number = int(row["value"])
    conn.execute("UPDATE settings SET value = ? WHERE key = 'next_code'", (str(number + 1),))
    return f"YF-{number:04d}"


def pick(data: dict, existing: dict | None, key: str, default=None):
    if key in data:
        return data[key]
    if existing is not None and key in existing:
        return existing[key]
    return default


def validate_clothes(data: dict, existing: dict | None, conn: sqlite3.Connection) -> tuple[dict, bool]:
    name = parse_name(pick(data, existing, "name", ""), "名称")
    category = parse_name(pick(data, existing, "category", ""), "类别", 20)
    seasons = normalize_seasons(pick(data, existing, "seasons", None))
    purchase_date = parse_date(pick(data, existing, "purchase_date", ""))
    purchase_price = parse_price(pick(data, existing, "purchase_price", None))
    brand = parse_optional_text(pick(data, existing, "brand", ""), "品牌", 40)
    color = parse_optional_text(pick(data, existing, "color", ""), "颜色", 20)
    description = parse_optional_text(pick(data, existing, "description", ""), "描述", 1000)
    fold_length = parse_positive(pick(data, existing, "fold_length", None), "折叠后的长")
    fold_width = parse_positive(pick(data, existing, "fold_width", None), "折叠后的宽")
    fold_thickness = parse_positive(pick(data, existing, "fold_thickness", None), "折叠后的厚")
    hang_length = parse_positive(pick(data, existing, "hang_length", None), "挂起后的长")
    hang_width = parse_positive(pick(data, existing, "hang_width", None), "挂起后的宽")
    hang_thickness = parse_positive(pick(data, existing, "hang_thickness", None), "挂起后的厚")
    store = pick(data, existing, "store", "fold")
    if store not in STORES:
        raise ApiError("请选择折叠或挂起")
    space_raw = pick(data, existing, "space_id", None)
    if space_raw in ("", None):
        space_id = None
    else:
        try:
            space_id = int(space_raw)
        except (TypeError, ValueError):
            raise ApiError("空间不对")
        if conn.execute("SELECT 1 FROM spaces WHERE id = ?", (space_id,)).fetchone() is None:
            raise ApiError("找不到这个空间", 404)
    locked = bool(pick(data, existing, "placement_locked", False))
    if locked and space_id is None:
        raise ApiError("要固定位置，先选一个空间")
    created = False
    if conn.execute("SELECT 1 FROM categories WHERE name = ?", (category,)).fetchone() is None:
        conn.execute(
            """
            INSERT INTO categories(
                name, fold_length, fold_width, fold_thickness,
                hang_length, hang_width, hang_thickness, hang_slots, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
            """,
            (category, fold_length, fold_width, fold_thickness, hang_length, hang_width, hang_thickness, now_text()),
        )
        created = True
    fields = {
        "name": name,
        "category": category,
        "seasons": seasons,
        "purchase_date": purchase_date,
        "purchase_price": purchase_price,
        "brand": brand,
        "color": color,
        "description": description,
        "fold_length": fold_length,
        "fold_width": fold_width,
        "fold_thickness": fold_thickness,
        "hang_length": hang_length,
        "hang_width": hang_width,
        "hang_thickness": hang_thickness,
        "store": store,
        "space_id": space_id,
        "placement_locked": 1 if locked else 0,
    }
    return fields, created


def insert_clothes(conn: sqlite3.Connection, fields: dict) -> int:
    stamp = now_text()
    code = alloc_code(conn)
    cur = conn.execute(
        """
        INSERT INTO clothes (
            code, name, category, seasons, purchase_date, purchase_price, brand, color, description,
            fold_length, fold_width, fold_thickness, hang_length, hang_width, hang_thickness,
            store, hang_slots, space_id, placement_locked,
            created_at, updated_at
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?,
            1, ?, ?, ?, ?
        )
        """,
        (
            code,
            fields["name"],
            fields["category"],
            json.dumps(fields["seasons"], ensure_ascii=False),
            fields["purchase_date"],
            fields["purchase_price"],
            fields["brand"],
            fields["color"],
            fields["description"],
            fields["fold_length"],
            fields["fold_width"],
            fields["fold_thickness"],
            fields["hang_length"],
            fields["hang_width"],
            fields["hang_thickness"],
            fields["store"],
            fields["space_id"],
            fields["placement_locked"],
            stamp,
            stamp,
        ),
    )
    return cur.lastrowid


def update_clothes(conn: sqlite3.Connection, cloth_id: int, fields: dict) -> None:
    conn.execute(
        """
        UPDATE clothes SET
            name=?, category=?, seasons=?, purchase_date=?, purchase_price=?, brand=?, color=?,
            description=?, fold_length=?, fold_width=?, fold_thickness=?,
            hang_length=?, hang_width=?, hang_thickness=?, store=?,
            space_id=?, placement_locked=?, updated_at=?
        WHERE id=?
        """,
        (
            fields["name"],
            fields["category"],
            json.dumps(fields["seasons"], ensure_ascii=False),
            fields["purchase_date"],
            fields["purchase_price"],
            fields["brand"],
            fields["color"],
            fields["description"],
            fields["fold_length"],
            fields["fold_width"],
            fields["fold_thickness"],
            fields["hang_length"],
            fields["hang_width"],
            fields["hang_thickness"],
            fields["store"],
            fields["space_id"],
            fields["placement_locked"],
            now_text(),
            cloth_id,
        ),
    )


def get_clothes_raw(conn: sqlite3.Connection, cloth_id: int) -> dict:
    row = conn.execute(
        """
        SELECT c.*, s.name AS space_name
        FROM clothes c
        LEFT JOIN spaces s ON s.id = c.space_id
        WHERE c.id = ?
        """,
        (cloth_id,),
    ).fetchone()
    if row is None:
        raise ApiError("找不到这件衣服", 404)
    current, _mode = effective_season(conn)
    return cloth_from_row(row, current)


def validate_space(data: dict, existing: dict | None, conn: sqlite3.Connection) -> dict:
    name = parse_name(pick(data, existing, "name", ""), "名称")
    kind = pick(data, existing, "kind", "")
    if kind not in KINDS:
        raise ApiError("请选择叠放或悬挂")
    length_cm = parse_optional_positive(pick(data, existing, "length_cm", None), "长")
    width_cm = parse_optional_positive(pick(data, existing, "width_cm", None), "宽")
    height_cm = parse_optional_positive(pick(data, existing, "height_cm", None), "高")
    hang_capacity = parse_optional_slots(pick(data, existing, "hang_capacity", None), "能挂的件数")
    if length_cm is None or width_cm is None or height_cm is None:
        raise ApiError("请填写长、宽、高")
    fill_ratio = parse_ratio(pick(data, existing, "fill_ratio", 0.7))
    seasons = normalize_seasons(pick(data, existing, "seasons", None))
    categories = normalize_categories(pick(data, existing, "categories", None), conn)
    role = pick(data, existing, "role", "")
    if role not in ROLES:
        raise ApiError("请选择这个空间用来放当季、换季，还是不限")
    sort_order = parse_sort(pick(data, existing, "sort_order", 0))
    note = parse_optional_text(pick(data, existing, "note", ""), "备注", 200)
    return {
        "name": name,
        "kind": kind,
        "length_cm": length_cm,
        "width_cm": width_cm,
        "height_cm": height_cm,
        "hang_capacity": hang_capacity,
        "fill_ratio": fill_ratio,
        "seasons": seasons,
        "categories": categories,
        "role": role,
        "sort_order": sort_order,
        "note": note,
    }


def write_space(conn: sqlite3.Connection, fields: dict, space_id: int | None) -> int:
    stamp = now_text()
    payload = (
        fields["name"],
        fields["kind"],
        fields["length_cm"],
        fields["width_cm"],
        fields["height_cm"],
        fields["hang_capacity"],
        fields["fill_ratio"],
        json.dumps(fields["seasons"], ensure_ascii=False),
        json.dumps(fields["categories"], ensure_ascii=False),
        fields["role"],
        fields["sort_order"],
        fields["note"],
        stamp,
    )
    if space_id is None:
        cur = conn.execute(
            """
            INSERT INTO spaces (
                name, kind, length_cm, width_cm, height_cm, hang_capacity, fill_ratio,
                seasons, categories, role, sort_order, note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (*payload, stamp),
        )
        return cur.lastrowid
    conn.execute(
        """
        UPDATE spaces SET
            name=?, kind=?, length_cm=?, width_cm=?, height_cm=?, hang_capacity=?, fill_ratio=?,
            seasons=?, categories=?, role=?, sort_order=?, note=?, updated_at=?
        WHERE id=?
        """,
        (*payload, space_id),
    )
    return space_id


def planner_clothes(conn: sqlite3.Connection) -> list[dict]:
    current, _mode = effective_season(conn)
    rows = conn.execute("SELECT * FROM clothes").fetchall()
    items = []
    for row in rows:
        cloth = cloth_from_row(row, current)
        items.append(
            {
                "id": cloth["id"],
                "code": cloth["code"],
                "name": cloth["name"],
                "category": cloth["category"],
                "color": cloth["color"],
                "brand": cloth["brand"],
                "seasons": cloth["seasons"],
                "placement_locked": cloth["placement_locked"],
                "space_id": cloth["space_id"],
                "fold_length": cloth["fold_length"],
                "fold_width": cloth["fold_width"],
                "fold_thickness": cloth["fold_thickness"],
                "hang_length": cloth["hang_length"],
                "hang_width": cloth["hang_width"],
                "hang_thickness": cloth["hang_thickness"],
                "store": cloth["store"],
            }
        )
    return items


def planner_spaces(conn: sqlite3.Connection) -> list[dict]:
    return [space_from_row(row) for row in conn.execute("SELECT * FROM spaces ORDER BY sort_order, id")]


def apply_plan(conn: sqlite3.Connection, data: dict) -> dict:
    items = data.get("items")
    if not isinstance(items, list):
        raise ApiError("没有规划结果")
    existing_rows = conn.execute("SELECT id, code, space_id, placement_locked FROM clothes").fetchall()
    by_id = {row["id"]: row for row in existing_rows}
    if {item.get("id") for item in items} != set(by_id):
        raise ApiError("衣服有变化，请重新生成规划")
    space_ids = {row["id"] for row in conn.execute("SELECT id FROM spaces")}
    updates = []
    for raw in items:
        if not isinstance(raw, dict) or raw.get("id") not in by_id:
            raise ApiError("衣服有变化，请重新生成规划")
        current = by_id[raw["id"]]
        space_raw = raw.get("space_id")
        if space_raw in ("", None):
            space_id = None
        else:
            try:
                space_id = int(space_raw)
            except (TypeError, ValueError):
                raise ApiError("空间不对")
            if space_id not in space_ids:
                raise ApiError("有空间已经不在了，请重新生成规划")
        locked_now = bool(current["placement_locked"]) and current["space_id"] in space_ids
        if locked_now:
            if space_id != current["space_id"]:
                raise ApiError(f"{current['code']} 的位置已固定")
            updates.append((current["space_id"], 1, current["id"]))
            continue
        locked = bool(raw.get("placement_locked")) and space_id is not None
        updates.append((space_id, 1 if locked else 0, current["id"]))
    stamp = now_text()
    for space_id, locked, cloth_id in updates:
        conn.execute(
            "UPDATE clothes SET space_id=?, placement_locked=?, updated_at=? WHERE id=?",
            (space_id, locked, stamp, cloth_id),
        )
    return {"ok": True, "updated": len(updates)}


def filters_from_query(parsed) -> dict:
    from urllib.parse import parse_qs

    qs = parse_qs(parsed.query)
    def one(key: str) -> str:
        return (qs.get(key) or [""])[0]
    return {"q": one("q"), "category": one("category"), "season": one("season"), "space": one("space_id")}


def handle_api(method: str, parsed, body: dict | None) -> tuple[dict, int]:
    parts = [part for part in parsed.path.split("/") if part]
    body = body or {}

    def db(fn):
        return with_db(fn)

    if parts == ["api", "clothes"] and method == "GET":
        filters = filters_from_query(parsed)
        clothes = db(lambda conn: fetch_clothes(conn, filters))
        return {"ok": True, "clothes": clothes}, 200
    if parts == ["api", "clothes"] and method == "POST":
        def create(conn):
            fields, created = validate_clothes(body, None, conn)
            cloth_id = insert_clothes(conn, fields)
            return {"ok": True, "clothes": get_clothes_raw(conn, cloth_id), "category_created": created}
        return db(create), 200
    if len(parts) == 3 and parts[:2] == ["api", "clothes"] and parts[2].isdigit():
        cloth_id = int(parts[2])
        if method == "PATCH":
            def edit(conn):
                existing = get_clothes_raw(conn, cloth_id)
                fields, created = validate_clothes(body, existing, conn)
                update_clothes(conn, cloth_id, fields)
                return {"ok": True, "clothes": get_clothes_raw(conn, cloth_id), "category_created": created}
            return db(edit), 200
        if method == "DELETE":
            def remove(conn):
                cur = conn.execute("DELETE FROM clothes WHERE id = ?", (cloth_id,))
                if cur.rowcount == 0:
                    raise ApiError("找不到这件衣服", 404)
                return {"ok": True}
            return db(remove), 200
    if parts == ["api", "spaces"] and method == "GET":
        return {"ok": True, "spaces": db(fetch_spaces)}, 200
    if parts == ["api", "spaces"] and method == "POST":
        def create_space(conn):
            fields = validate_space(body, None, conn)
            space_id = write_space(conn, fields, None)
            spaces = fetch_spaces(conn)
            space = next(item for item in spaces if item["id"] == space_id)
            return {"ok": True, "space": space}
        return db(create_space), 200
    if len(parts) == 3 and parts[:2] == ["api", "spaces"] and parts[2].isdigit():
        space_id = int(parts[2])
        if method == "PATCH":
            def edit_space(conn):
                row = conn.execute("SELECT * FROM spaces WHERE id = ?", (space_id,)).fetchone()
                if row is None:
                    raise ApiError("找不到这个空间", 404)
                fields = validate_space(body, space_from_row(row), conn)
                write_space(conn, fields, space_id)
                spaces = fetch_spaces(conn)
                return {"ok": True, "space": next(item for item in spaces if item["id"] == space_id)}
            return db(edit_space), 200
        if method == "DELETE":
            def remove_space(conn):
                if conn.execute("SELECT 1 FROM spaces WHERE id = ?", (space_id,)).fetchone() is None:
                    raise ApiError("找不到这个空间", 404)
                stamp = now_text()
                conn.execute(
                    "UPDATE clothes SET space_id = NULL, placement_locked = 0, updated_at = ? WHERE space_id = ?",
                    (stamp, space_id),
                )
                conn.execute("DELETE FROM spaces WHERE id = ?", (space_id,))
                return {"ok": True}
            return db(remove_space), 200
    if parts == ["api", "categories"] and method == "GET":
        return {"ok": True, "categories": db(fetch_categories)}, 200
    if parts == ["api", "settings"] and method == "GET":
        return {"ok": True, "settings": db(settings_payload)}, 200
    if parts == ["api", "settings"] and method == "PATCH":
        def save_settings(conn):
            if "manual_season" not in body:
                raise ApiError("请指定季节")
            value = body["manual_season"]
            if value not in ("", *SEASONS):
                raise ApiError("季节只能是春、夏、秋、冬")
            conn.execute(
                """
                INSERT INTO settings(key, value) VALUES ('manual_season', ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (value,),
            )
            return {"ok": True, "settings": settings_payload(conn)}
        return db(save_settings), 200
    if parts == ["api", "summary"] and method == "GET":
        return {"ok": True, "summary": db(summary_payload)}, 200
    if parts == ["api", "plan", "preview"] and method == "POST":
        def preview(conn):
            current, mode = effective_season(conn)
            plan = plan_closet(planner_clothes(conn), planner_spaces(conn), current)
            plan["current_season"] = current
            plan["season_mode"] = mode
            return {"ok": True, "plan": plan}
        return db(preview), 200
    if parts == ["api", "plan", "apply"] and method == "POST":
        return db(lambda conn: apply_plan(conn, body)), 200
    raise ApiError("找不到这个地址", 404)


class Handler(BaseHTTPRequestHandler):
    server_version = "Closet/1.0"

    def do_GET(self):
        self.dispatch("GET")

    def do_POST(self):
        self.dispatch("POST")

    def do_PATCH(self):
        self.dispatch("PATCH")

    def do_DELETE(self):
        self.dispatch("DELETE")

    def dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        try:
            if parsed.path.startswith("/api/"):
                body = self.read_body() if method in ("POST", "PATCH") else None
                payload, status = handle_api(method, parsed, body)
                self.send_json(payload, status)
            elif method == "GET":
                self.serve_static(parsed.path)
            else:
                self.send_json({"ok": False, "error": "不支持这个操作"}, 405)
        except ApiError as err:
            self.send_json({"ok": False, "error": err.message}, err.status)
        except Exception:
            traceback.print_exc()
            self.send_json({"ok": False, "error": "本机服务出错了"}, 500)

    def read_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length == 0:
            return {}
        if length > 2_000_000:
            raise ApiError("数据太大了")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            raise ApiError("数据格式不对")
        if not isinstance(data, dict):
            raise ApiError("数据格式不对")
        return data

    def send_json(self, data: dict, status: int = 200) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def serve_static(self, path: str) -> None:
        if path in ("/", ""):
            path = "/index.html"
        rel = path.lstrip("/")
        if rel == "favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        root = STATIC.resolve()
        file = (root / rel).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            self.send_json({"ok": False, "error": "找不到这个页面"}, 404)
            return
        kind = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
        }.get(file.suffix, "application/octet-stream")
        content = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s - %s\n" % (self.log_date_time_string(), fmt % args))


def serve(start_port: int = 8765) -> None:
    with_db(lambda conn: None)
    httpd = None
    last_error = None
    for port in range(start_port, start_port + 10):
        try:
            httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError as err:
            last_error = err
    if httpd is None:
        raise SystemExit(f"端口 {start_port} 起的十个都被占用了：{last_error}")
    httpd.daemon_threads = True
    port = httpd.server_address[1]
    print(f"衣橱已打开: http://127.0.0.1:{port}")
    print("数据在 data/closet.db，复制这个文件就是备份。按 Ctrl+C 停止。")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
    finally:
        httpd.server_close()


def self_check() -> None:
    def cloth(**kwargs):
        base = {
            "id": 1,
            "code": "YF-0001",
            "name": "衬衫",
            "category": "上装",
            "color": "",
            "brand": "",
            "seasons": ["冬"],
            "placement_locked": False,
            "space_id": None,
            "store": "fold",
            "fold_length": 30,
            "fold_width": 25,
            "fold_thickness": 2.5,
            "hang_length": 40,
            "hang_width": 10,
            "hang_thickness": 25,
        }
        base.update(kwargs)
        return base

    def space(**kwargs):
        base = {
            "id": 1,
            "name": "空间",
            "kind": "stack",
            "length_cm": 100,
            "width_cm": 100,
            "height_cm": 100,
            "hang_capacity": None,
            "fill_ratio": 1,
            "seasons": ["春", "夏", "秋", "冬"],
            "categories": ["上装", "下装"],
            "role": "any",
            "sort_order": 0,
        }
        base.update(kwargs)
        return base

    def find(plan, code):
        return next(item for item in plan["items"] if item["code"] == code)

    def expect(plan, code, status, space_name=None, reason_has=None):
        item = find(plan, code)
        assert item["status"] == status, (code, item)
        if space_name is not None:
            assert item["space_name"] == space_name, (code, item)
        if reason_has is not None:
            assert reason_has in item["reason"], (code, item["reason"])

    wardrobe = space(
        id=1,
        name="卧室衣柜-挂",
        kind="hang",
        length_cm=50,
        width_cm=50,
        height_cm=10,
        role="in_season",
    )
    box = space(
        id=2,
        name="收纳箱001",
        kind="stack",
        length_cm=40,
        width_cm=30,
        height_cm=20,
        fill_ratio=0.7,
        role="off_season",
        sort_order=1,
    )
    hanging = {"store": "hang", "hang_length": 40, "hang_width": 10, "hang_thickness": 25}
    pants = {"store": "hang", "hang_length": 50, "hang_width": 10, "hang_thickness": 30}
    plan = plan_closet(
        [
            cloth(id=1, code="YF-0001", name="深蓝衬衫", category="上装", seasons=["冬"], **hanging),
            cloth(id=2, code="YF-0002", name="黑裤子", category="下装", seasons=["冬"], **pants),
            cloth(id=3, code="YF-0003", name="灰毛衣", category="上装", seasons=["冬"], **hanging),
            cloth(id=4, code="YF-0004", name="白T恤", category="上装", seasons=["夏"]),
            cloth(id=5, code="YF-0005", name="短裤", category="下装", seasons=["夏"], fold_length=34, fold_width=28, fold_thickness=3),
        ],
        [wardrobe, box],
        "冬",
    )
    expect(plan, "YF-0002", "placed", "卧室衣柜-挂")
    expect(plan, "YF-0001", "placed", "卧室衣柜-挂")
    expect(plan, "YF-0003", "unplaced", "", "卧室衣柜-挂 已满")
    expect(plan, "YF-0004", "placed", "收纳箱001")
    expect(plan, "YF-0005", "placed", "收纳箱001")

    plan = plan_closet(
        [
            cloth(id=4, code="YF-0004", seasons=["夏"], placement_locked=True, space_id=1, **hanging),
            cloth(id=1, code="YF-0001", seasons=["冬"], **hanging),
            cloth(id=2, code="YF-0002", seasons=["冬"], category="下装", **pants),
            cloth(id=3, code="YF-0003", seasons=["冬"], **hanging),
        ],
        [wardrobe, box],
        "冬",
    )
    expect(plan, "YF-0004", "kept", "卧室衣柜-挂", "位置已锁定")
    expect(plan, "YF-0002", "placed", "卧室衣柜-挂")
    expect(plan, "YF-0001", "unplaced", "", "已满")
    expect(plan, "YF-0003", "unplaced", "", "已满")

    shelf = space(
        id=1,
        name="当季隔板",
        kind="stack",
        length_cm=50,
        width_cm=10,
        height_cm=10,
        fill_ratio=1,
        hang_capacity=None,
        role="in_season",
    )
    bin_space = space(
        id=2,
        name="大箱",
        kind="stack",
        length_cm=100,
        width_cm=100,
        height_cm=100,
        fill_ratio=1,
        hang_capacity=None,
        role="any",
        sort_order=1,
    )
    plan = plan_closet(
        [
            cloth(id=1, code="YF-0001", seasons=["冬"], fold_length=10, fold_width=10, fold_thickness=1),
            cloth(id=2, code="YF-0002", seasons=["冬"], fold_length=50, fold_width=10, fold_thickness=10),
        ],
        [shelf, bin_space],
        "冬",
    )
    expect(plan, "YF-0002", "placed", "当季隔板")
    expect(plan, "YF-0001", "placed", "大箱")

    plan = plan_closet(
        [
            cloth(id=1, code="YF-0001", seasons=["冬"]),
            cloth(id=2, code="YF-0002", seasons=["冬"]),
        ],
        [
            space(id=1, name="衣柜", length_cm=25, width_cm=25, height_cm=3, role="in_season"),
            space(id=2, name="门后", role="any", sort_order=1),
        ],
        "冬",
    )
    expect(plan, "YF-0001", "placed", "衣柜")
    expect(plan, "YF-0002", "placed", "门后")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["冬"])],
        [space(id=1, name="冬箱", role="off_season", kind="stack")],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "没有当季常穿的空间能收它")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", category="下装", seasons=["冬"])],
        [space(id=1, name="上衣箱", categories=["上装"], role="in_season")],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "没有收这类季节和类别的空间")

    plan = plan_closet([cloth()], [], "冬")
    expect(plan, "YF-0001", "unplaced", "", "还没有可用的空间")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", fold_length=40, fold_width=40, fold_thickness=10, seasons=["冬"])],
        [
            space(
                id=1,
                name="小抽屉",
                kind="stack",
                length_cm=20,
                width_cm=20,
                height_cm=20,
                fill_ratio=1,
                hang_capacity=None,
                role="any",
            )
        ],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "小抽屉 还差约 8 升")

    plan = plan_closet(
        [
            cloth(id=1, code="YF-0001", store="hang", hang_length=20, hang_width=10, hang_thickness=10, placement_locked=True, space_id=1, seasons=["冬"]),
            cloth(id=2, code="YF-0002", store="hang", hang_length=20, hang_width=10, hang_thickness=10, seasons=["冬"]),
        ],
        [space(id=1, name="衣柜", kind="hang", length_cm=30, width_cm=10, height_cm=10, role="in_season")],
        "冬",
    )
    expect(plan, "YF-0002", "unplaced", "", "衣柜 还差约 1 升")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["夏"])],
        [
            space(id=1, name="换季箱", role="off_season", kind="stack"),
            space(id=2, name="备用", role="any", kind="stack", sort_order=0),
        ],
        "冬",
    )
    expect(plan, "YF-0001", "placed", "换季箱")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["冬"])],
        [
            space(id=1, name="后挂", role="in_season", sort_order=5),
            space(id=2, name="前挂", role="in_season", sort_order=1),
        ],
        "冬",
    )
    expect(plan, "YF-0001", "placed", "前挂")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["春", "夏", "秋", "冬"])],
        [
            space(id=1, name="衣柜", role="in_season"),
            space(id=2, name="换季箱", role="off_season", sort_order=1),
        ],
        "冬",
    )
    expect(plan, "YF-0001", "placed", "衣柜")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["夏"])],
        [space(id=1, name="夏箱", role="in_season", seasons=["夏"], hang_capacity=2)],
        "夏",
    )
    expect(plan, "YF-0001", "placed", "夏箱")
    plan = plan_closet(
        [cloth(id=1, code="YF-0001", seasons=["冬"])],
        [space(id=1, name="夏箱", role="in_season", seasons=["夏"], hang_capacity=2)],
        "夏",
    )
    expect(plan, "YF-0001", "unplaced", "", "没有收这类季节和类别的空间")

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", fold_length=40, fold_width=40, fold_thickness=10, seasons=["冬"])],
        [
            space(
                id=1,
                name="小箱",
                kind="stack",
                length_cm=10,
                width_cm=10,
                height_cm=1,
                fill_ratio=1,
                hang_capacity=None,
                role="any",
            ),
            space(
                id=2,
                name="抽屉",
                kind="stack",
                length_cm=30,
                width_cm=25,
                height_cm=20,
                fill_ratio=1,
                hang_capacity=None,
                role="any",
                sort_order=1,
            ),
        ],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "抽屉 还差约 1 升")
    assert "小箱" not in find(plan, "YF-0001")["reason"]

    plan = plan_closet(
        [cloth(id=1, code="YF-0001", store="fold", seasons=["冬"])],
        [space(id=1, name="衣杆", kind="hang", role="in_season")],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "这件是折叠的，只放叠放空间")
    plan = plan_closet(
        [cloth(id=1, code="YF-0001", store="hang", seasons=["冬"], hang_length=10, hang_width=10, hang_thickness=10)],
        [space(id=1, name="抽屉", kind="stack", role="in_season")],
        "冬",
    )
    expect(plan, "YF-0001", "unplaced", "", "这件是挂起的，只放悬挂空间")
    plan = plan_closet(
        [
            cloth(id=1, code="YF-0001", store="hang", seasons=["冬"], hang_length=10, hang_width=10, hang_thickness=10, fold_length=1, fold_width=1, fold_thickness=1),
            cloth(id=2, code="YF-0002", store="hang", seasons=["冬"], hang_length=20, hang_width=10, hang_thickness=10, fold_length=1, fold_width=1, fold_thickness=1),
        ],
        [space(id=1, name="衣杆", kind="hang", length_cm=20, width_cm=10, height_cm=10, role="in_season")],
        "冬",
    )
    expect(plan, "YF-0002", "placed", "衣杆")
    expect(plan, "YF-0001", "unplaced", "", "衣杆 已满")


if __name__ == "__main__":
    if "--check" in sys.argv:
        self_check()
        print("planner ok")
    else:
        serve()
