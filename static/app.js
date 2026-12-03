const SEASONS = ["春", "夏", "秋", "冬"];
const SECTIONS = ["overview", "clothes", "spaces", "plan"];
const SEASON_WORD = { 春: "春天", 夏: "夏天", 秋: "秋天", 冬: "冬天" };
const ROLE_LABEL = { in_season: "当季常穿", off_season: "换季收纳", any: "不限" };
const ROLE_CLASS = { in_season: "role-in", off_season: "role-off", any: "role-any" };

const state = {
  section: "overview",
  clothes: [],
  spaces: [],
  categories: [],
  settings: { current_season: "冬", season_mode: "auto", manual_season: "" },
  summary: { total: 0, categories: [], in_season: 0, off_season: 0, unplaced: 0, total_price: 0, priced_count: 0, current_season: "冬", season_mode: "auto" },
  query: "",
  category: "",
  season: "",
  space: "",
  plan: null,
  notice: "",
  noticeType: "ok",
  loadError: "",
  busy: "",
};

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function yuan(value) {
  const text = Number(value).toLocaleString("zh-CN", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return "¥" + text;
}

function formatL(liters) {
  const rounded = Math.round((Number(liters) + 1e-9) * 10) / 10;
  if (Number.isInteger(rounded)) return String(rounded);
  return rounded.toFixed(1);
}

function trimNum(value) {
  if (value == null || value === "") return "—";
  const num = Number(value);
  if (Number.isInteger(num)) return String(num);
  return String(Math.round(num * 100) / 100);
}

function seasonText(list) {
  if (!list || !list.length) return "—";
  if (list.length === 4) return "四季";
  return list.join("");
}

function autoSeason() {
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 5) return "春";
  if (month >= 6 && month <= 8) return "夏";
  if (month >= 9 && month <= 11) return "秋";
  return "冬";
}

async function api(path, options = {}) {
  const headers = { Accept: "application/json" };
  const init = { method: options.method || "GET", headers };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(options.body);
  }
  const response = await fetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "没有完成");
  }
  return data;
}

function bannerHtml() {
  if (state.loadError) return `<p class="banner warn" role="alert">${esc(state.loadError)}</p>`;
  if (!state.notice) return "";
  const kind = state.noticeType === "warn" ? "warn" : "ok";
  return `<p class="banner ${kind}" role="status">${esc(state.notice)}</p>`;
}

function seasonChecks(selected, name = "seasons") {
  return SEASONS.map((season) => {
    const on = selected.includes(season) ? "checked" : "";
    return `<label><input type="checkbox" name="${name}" value="${season}" ${on}> ${season}</label>`;
  }).join("");
}

function categoryDefaults(name) {
  return state.categories.find((item) => item.name === name) || {
    fold_length: 30,
    fold_width: 25,
    fold_thickness: 2.5,
    hang_length: 45,
    hang_width: 3,
    hang_thickness: 70,
  };
}

function applyDefaults(form, name) {
  const defaults = categoryDefaults(name);
  form.fold_length.value = defaults.fold_length;
  form.fold_width.value = defaults.fold_width;
  form.fold_thickness.value = defaults.fold_thickness;
  form.hang_length.value = defaults.hang_length;
  form.hang_width.value = defaults.hang_width;
  form.hang_thickness.value = defaults.hang_thickness;
  refreshStoreChoice(form);
}

function volumeText(length, width, thickness) {
  const l = Number(length);
  const w = Number(width);
  const t = Number(thickness);
  if (!(l > 0 && w > 0 && t > 0)) return "";
  return `约 ${formatL((l * w * t) / 1000)} 升`;
}

function refreshStoreChoice(form) {
  if (!form || form.id !== "clothes-form") return;
  const store = form.querySelector("input[name=store]:checked")?.value || "fold";
  form.querySelectorAll("[data-store-panel]").forEach((panel) => {
    panel.classList.toggle("is-chosen", panel.dataset.storePanel === store);
  });
  const fold = form.querySelector("[data-volume=fold]");
  const hang = form.querySelector("[data-volume=hang]");
  if (fold) fold.textContent = volumeText(form.fold_length.value, form.fold_width.value, form.fold_thickness.value);
  if (hang) hang.textContent = volumeText(form.hang_length.value, form.hang_width.value, form.hang_thickness.value);
}

function spaceOptions(selected) {
  const current = selected == null ? "" : String(selected);
  const options = [`<option value="">未安置</option>`];
  state.spaces.forEach((space) => {
    const on = String(space.id) === current ? "selected" : "";
    options.push(`<option value="${space.id}" ${on}>${esc(space.name)}</option>`);
  });
  return options.join("");
}

function usageLine(space) {
  if (!(Number(space.length_cm) > 0 && Number(space.width_cm) > 0 && Number(space.height_cm) > 0)) {
    return "还没填长、宽、高";
  }
  const usedL = formatL(space.used / 1000);
  const capL = formatL(space.capacity / 1000);
  const left = space.capacity - space.used;
  const base = `已用 ${usedL} / ${capL} 升`;
  if (left > 1) return `${base}，还剩 ${formatL(left / 1000)} 升`;
  if (left >= -1) return `${base}，已经放满`;
  return `${base}，超出 ${formatL(-left / 1000)} 升`;
}

function fillMarks(space) {
  const over = space.used > space.capacity + 1e-6;
  const pct = space.capacity > 0 ? Math.min(100, Math.max(0, (space.used / space.capacity) * 100)) : 0;
  return `<div class="meter${over ? " over" : ""}"><span style="width:${pct}%"></span></div>`;
}

function spaceCard(space, manage) {
  const over = space.used > space.capacity + 1e-6;
  const shown = space.clothes.slice(0, 12);
  const more = space.clothes.length - shown.length;
  const codes = shown.map((item) => {
    const title = item.color ? `${item.name} · ${item.color}` : item.name;
    return `<button type="button" class="label-code" data-action="find-code" data-code="${esc(item.code)}" title="${esc(title)}">${esc(item.code)}</button>`;
  }).join("");
  const moreText = more > 0 ? `<span class="hint">还有 ${more} 件</span>` : "";
  const note = space.note ? `<p class="hint">${esc(space.note)}</p>` : "";
  const how = space.kind === "hang" ? "悬挂" : "叠放";
  const dims = Number(space.length_cm) > 0
    ? `${how}，${trimNum(space.length_cm)} × ${trimNum(space.width_cm)} × ${trimNum(space.height_cm)} 厘米，能用上的比例 ${trimNum(space.fill_ratio)}`
    : `${how}，还没填尺寸`;
  const actions = manage ? `
    <div class="card-actions">
      <button type="button" class="btn quiet" data-action="edit-space" data-id="${space.id}">修改</button>
      <button type="button" class="btn danger" data-action="delete-space" data-id="${space.id}">删除</button>
    </div>` : "";
  return `
    <article class="space-card ${ROLE_CLASS[space.role] || ""} ${over ? "over" : ""}">
      <div class="card-top">
        <h3>${esc(space.name)}</h3>
        <span class="role-pill">${ROLE_LABEL[space.role] || ""}</span>
      </div>
      <p class="dims">${dims}</p>
      ${fillMarks(space)}
      <p class="hint">${usageLine(space)}</p>
      <p class="rules">收 ${seasonText(space.seasons)} · ${esc(space.categories.join("、"))}</p>
      ${note}
      <div class="codes">${codes || `<span class="hint">里面还是空的</span>`}${moreText}</div>
      ${actions}
    </article>`;
}

function locationHtml(item) {
  if (!item.space_name) return `<span class="miss-tag">未安置</span>`;
  const pin = item.placement_locked ? `<span class="pin">固定</span>` : "";
  return `<span class="loc-tag">${esc(item.space_name)}${pin}</span>`;
}

function filteredClothes() {
  const tokens = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return state.clothes.filter((item) => {
    if (state.category && item.category !== state.category) return false;
    if (state.season && !item.seasons.includes(state.season)) return false;
    if (state.space === "none" && item.space_id) return false;
    if (state.space && state.space !== "none" && String(item.space_id) !== state.space) return false;
    if (!tokens.length) return true;
    const hay = [item.code, item.name, item.brand, item.color, item.description].join(" ").toLowerCase();
    return tokens.every((token) => hay.includes(token));
  });
}

function renderOverview() {
  const summary = state.summary;
  let tally = "还没有记下衣服。";
  if (summary.total) {
    const cats = summary.categories.map((item) => `${item.name} ${item.count} 件`).join("，");
    const season = SEASON_WORD[summary.current_season] || summary.current_season;
    tally = `${cats}。按${season}算，当季 ${summary.in_season} 件，换季 ${summary.off_season} 件。`;
    tally += summary.unplaced ? `有 ${summary.unplaced} 件还没有位置。` : "都已经放进空间了。";
    if (summary.priced_count) {
      tally += `记了价格的 ${summary.priced_count} 件，一共 ${yuan(summary.total_price)}。`;
    }
  }
  const seasonButtons = [{ value: "", label: `自动（${SEASON_WORD[autoSeason()]}）` }]
    .concat(SEASONS.map((season) => ({ value: season, label: SEASON_WORD[season] })))
    .map((item) => {
      const on = state.settings.season_mode === "auto" ? item.value === "" : state.settings.manual_season === item.value;
      return `<button type="button" class="btn quiet" role="radio" aria-checked="${on ? "true" : "false"}" data-action="set-season" data-season="${item.value}">${item.label}</button>`;
    }).join("");
  const cards = state.spaces.length
    ? `<div class="space-grid">${state.spaces.map((space) => spaceCard(space, false)).join("")}</div>`
    : `<div class="empty"><p>还没有空间。衣柜有挂杆又有格子的话，分成两个空间来记。</p><button type="button" class="btn" data-action="new-space">加一个空间</button></div>`;
  const emptyClothes = summary.total ? "" : `<p><button type="button" class="btn" data-action="new-clothes">记一件衣服</button></p>`;
  return `
    <section>
      <div class="section-head"><h2>总览</h2></div>
      ${bannerHtml()}
      <p class="tally">${esc(tally)}</p>
      ${emptyClothes}
      <div class="season-switch" role="radiogroup" aria-label="当前季节">${seasonButtons}</div>
      <p class="hint">这里只决定哪一季算当季，衣服不会马上搬家。要重新分配，打开规划。</p>
      <h3 class="quiet-title">各个空间</h3>
      <p class="hint">顶边是蓝色的，收当季；铜色的收换季；灰色的不限。</p>
      ${cards}
    </section>`;
}

function renderClothes() {
  const rows = filteredClothes();
  const filtering = Boolean(state.query || state.category || state.season || state.space);
  const countLine = filtering ? `共 ${state.clothes.length} 件，当前 ${rows.length} 件` : `共 ${state.clothes.length} 件`;
  const categoryOptions = [`<option value="">全部类别</option>`].concat(state.categories.map((item) => {
    const on = item.name === state.category ? "selected" : "";
    return `<option value="${esc(item.name)}" ${on}>${esc(item.name)}</option>`;
  })).join("");
  const seasonOptions = [`<option value="">全部季节</option>`].concat(SEASONS.map((season) => {
    const on = season === state.season ? "selected" : "";
    return `<option value="${season}" ${on}>${season}</option>`;
  })).join("");
  const spaceFilter = [`<option value="">全部空间</option>`, `<option value="none" ${state.space === "none" ? "selected" : ""}>未安置</option>`]
    .concat(state.spaces.map((space) => {
      const on = String(space.id) === state.space ? "selected" : "";
      return `<option value="${space.id}" ${on}>${esc(space.name)}</option>`;
    })).join("");
  let body = "";
  if (!state.clothes.length) {
    body = `<div class="empty"><p>还没有衣服。先记一件，编号会自动编成 YF-0001 这样。</p><button type="button" class="btn" data-action="new-clothes">记一件衣服</button></div>`;
  } else if (!rows.length) {
    body = `<div class="empty"><p>没有符合的衣服。换个词，或清空筛选。</p></div>`;
  } else {
    body = `<div class="table-wrap"><table class="sheet"><thead><tr>
      <th scope="col">编号</th><th scope="col">名称</th><th scope="col">类别</th><th scope="col">季节</th>
      <th scope="col">颜色</th><th scope="col">品牌</th><th scope="col" class="num">价格</th><th scope="col">所在空间</th><th scope="col"></th>
    </tr></thead><tbody>
      ${rows.map((item) => `<tr>
        <td data-label="编号"><button type="button" class="label-code" data-action="edit-clothes" data-id="${item.id}">${esc(item.code)}</button></td>
        <td data-label="名称">${esc(item.name)}</td>
        <td data-label="类别">${esc(item.category)} · ${item.store === "hang" ? "挂起" : "折叠"}</td>
        <td data-label="季节">${seasonText(item.seasons)}</td>
        <td data-label="颜色">${esc(item.color || "—")}</td>
        <td data-label="品牌">${esc(item.brand || "—")}</td>
        <td data-label="价格" class="num">${item.purchase_price == null ? "—" : yuan(item.purchase_price)}</td>
        <td data-label="所在空间">${locationHtml(item)}</td>
        <td data-label="操作"><div class="row-actions">
          <button type="button" class="btn quiet" data-action="edit-clothes" data-id="${item.id}">修改</button>
          <button type="button" class="btn danger" data-action="delete-clothes" data-id="${item.id}">删除</button>
        </div></td>
      </tr>`).join("")}
    </tbody></table></div>`;
  }
  const clear = filtering ? `<button type="button" class="btn quiet" data-action="clear-filters">清空筛选</button>` : "";
  return `
    <section>
      <div class="section-head">
        <h2>衣服</h2>
        <button type="button" class="btn" data-action="new-clothes">记一件衣服</button>
      </div>
      ${bannerHtml()}
      <p class="hint">${countLine}</p>
      <div class="toolbar">
        <select id="filter-category" aria-label="按类别">${categoryOptions}</select>
        <select id="filter-season" aria-label="按季节">${seasonOptions}</select>
        <select id="filter-space" aria-label="按空间">${spaceFilter}</select>
        ${clear}
      </div>
      ${body}
    </section>`;
}

function renderSpaces() {
  const cards = state.spaces.length
    ? `<div class="space-grid">${state.spaces.map((space) => spaceCard(space, true)).join("")}</div>`
    : `<div class="empty"><p>还没有空间。例如卧室衣柜、收纳箱001。衣柜如果又有挂杆又有格子，请分成两个空间。</p><button type="button" class="btn" data-action="new-space">加一个空间</button></div>`;
  return `
    <section>
      <div class="section-head">
        <h2>空间</h2>
        <button type="button" class="btn" data-action="new-space">加一个空间</button>
      </div>
      ${bannerHtml()}
      <p class="hint">悬挂空间只收挂起的衣服，叠放空间只收折叠的衣服。两种都按长 × 宽 × 高 × 比例算体积。删掉空间时，里面的衣服变成未安置，衣服还在。</p>
      ${cards}
    </section>`;
}

function planUsage(space) {
  let used = 0;
  state.plan.items.forEach((item) => {
    if (item.space_id !== space.id) return;
    used += item.volume_cm3;
  });
  return used;
}

function planSelect(item) {
  if (item.locked) {
    return `<span class="loc-tag">${esc(item.space_name)}</span>`;
  }
  const options = [`<option value="">待安置</option>`].concat(state.plan.spaces.map((space) => {
    const on = item.space_id === space.id ? "selected" : "";
    return `<option value="${space.id}" ${on}>${esc(space.name)}</option>`;
  })).join("");
  return `<select data-action="plan-space" data-id="${item.id}" aria-label="${esc(item.code)} 放到">${options}</select>`;
}

function planRow(item) {
  const bits = [item.category, item.store === "hang" ? "挂起" : "折叠", seasonText(item.seasons), item.color, item.brand].filter(Boolean).join(" · ");
  const size = `${item.store === "hang" ? "挂起" : "折叠"}，约 ${formatL(item.volume_cm3 / 1000)} 升`;
  let note = item.reason || "";
  if (!item.locked && item.space_id && item.space_id !== item.suggested_space_id) {
    note = "已改，保存后会固定在这里";
  }
  return `
    <div class="plan-row">
      <div>
        <div class="plan-main">
          <span class="label-code">${esc(item.code)}</span>
          <strong>${esc(item.name)}</strong>
          <span class="hint">${esc(bits)}</span>
        </div>
        <p class="hint">${size}${note ? `。${esc(note)}` : ""}</p>
      </div>
      <div class="plan-side">${planSelect(item)}</div>
    </div>`;
}

function renderPlan() {
  const season = SEASON_WORD[state.settings.current_season] || "";
  const mode = state.settings.season_mode === "manual" ? "你指定的" : "按月份";
  let result = "";
  if (!state.clothes.length) {
    result = `<div class="empty"><p>还没有衣服可以分。</p><button type="button" class="btn" data-action="new-clothes">记一件衣服</button></div>`;
  } else if (!state.plan) {
    result = `<p class="hint">点生成规划后先看预览。确认并保存之后，位置才会改。</p>`;
  } else {
    const unplaced = state.plan.items.filter((item) => !item.space_id);
    const spaces = [...state.plan.spaces].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    const groups = spaces.map((space) => ({ space, rows: state.plan.items.filter((item) => item.space_id === space.id) })).filter((group) => group.rows.length);
    const unplacedBlock = unplaced.length ? `
      <section class="plan-group unplaced">
        <h3>待安置 ${unplaced.length} 件</h3>
        ${unplaced.map(planRow).join("")}
      </section>` : `<p class="banner ok">这次每件衣服都有地方。</p>`;
    const groupBlocks = groups.map(({ space, rows }) => {
      const used = planUsage(space);
      const over = used > space.capacity + 1e-6;
      const line = `已排 ${formatL(used / 1000)} / ${formatL(space.capacity / 1000)} 升${over ? "，超出了" : ""}`;
      return `
        <section class="plan-group ${ROLE_CLASS[space.role] || ""} ${over ? "over" : ""}">
          <h3>${esc(space.name)}</h3>
          <p class="hint">${line} · ${ROLE_LABEL[space.role] || ""}</p>
          ${rows.map(planRow).join("")}
        </section>`;
    }).join("");
    result = `
      ${unplacedBlock}
      ${groupBlocks}
      <button type="button" class="btn" data-action="apply-plan" ${state.busy ? "disabled" : ""}>${state.busy === "apply" ? "正在保存…" : "确认并保存"}</button>`;
  }
  return `
    <section>
      <div class="section-head">
        <h2>规划</h2>
        <button type="button" class="btn" data-action="preview-plan" ${!state.clothes.length || state.busy ? "disabled" : ""}>${state.busy === "preview" ? "正在计算…" : "生成规划"}</button>
      </div>
      ${bannerHtml()}
      <p class="hint">折叠的衣服按折叠体积放进叠放空间，挂起的按挂起体积放进悬挂空间。当前按${season}分（${mode}）。固定过的衣服保持不动。</p>
      ${result}
    </section>`;
}

function render(options = {}) {
  const keepScroll = Boolean(options.keepScroll);
  const y = keepScroll ? window.scrollY : 0;
  const main = document.getElementById("app");
  const view = {
    overview: renderOverview,
    clothes: renderClothes,
    spaces: renderSpaces,
    plan: renderPlan,
  }[state.section] || renderOverview;
  main.innerHTML = view();
  document.querySelectorAll("[data-nav]").forEach((button) => {
    if (button.dataset.nav === state.section) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  const count = document.getElementById("mast-count");
  count.textContent = state.summary.total ? `${state.summary.total} 件在册` : "还是空的";
  if (!keepScroll) {
    main.classList.remove("rise");
    void main.offsetWidth;
    main.classList.add("rise");
  }
  window.scrollTo(0, y);
}

function setSection(name) {
  if (!SECTIONS.includes(name)) name = "overview";
  state.section = name;
  state.notice = "";
  state.loadError = "";
  const next = `#${name}`;
  if (location.hash !== next) {
    location.hash = next;
    return;
  }
  render();
}

function clothesFormHtml(cloth) {
  const selectedCategory = cloth ? cloth.category : (state.categories[0]?.name || "上装");
  const defaults = categoryDefaults(selectedCategory);
  const seasons = cloth ? cloth.seasons : [state.settings.current_season];
  const title = cloth ? "修改这件衣服" : "记一件衣服";
  const categoryOptions = state.categories.map((item) => {
    const on = item.name === selectedCategory ? "selected" : "";
    return `<option value="${esc(item.name)}" ${on}>${esc(item.name)}</option>`;
  }).join("") + `<option value="__new__">新类别…</option>`;
  const remove = cloth ? `<button type="button" class="btn danger" data-action="delete-clothes" data-id="${cloth.id}">删除</button>` : `<span></span>`;
  return `
    <form id="clothes-form" class="dialog-body" data-id="${cloth ? cloth.id : ""}">
      <div class="dialog-head"><h2 id="clothes-dialog-title">${title}</h2></div>
      <p class="form-error"></p>
      <div class="form-grid">
        <label class="field"><span>名称</span><input name="name" type="text" value="${esc(cloth?.name || "")}"></label>
        <label class="field"><span>类别</span><select name="category">${categoryOptions}</select></label>
        <label class="field wide" data-new-category hidden><span>新类别名称</span><input name="new_category" type="text"></label>
        <div class="field wide"><span class="check-label">适应季节</span><div class="checks">${seasonChecks(seasons)}</div></div>
        <label class="field"><span>颜色</span><input name="color" type="text" value="${esc(cloth?.color || "")}"></label>
        <label class="field"><span>品牌</span><input name="brand" type="text" value="${esc(cloth?.brand || "")}"></label>
        <label class="field"><span>购入日期</span><input name="purchase_date" type="date" value="${esc(cloth?.purchase_date || "")}"></label>
        <label class="field"><span>购入价格（元）</span><input name="purchase_price" type="number" min="0" step="0.01" value="${cloth?.purchase_price ?? ""}"></label>
        <label class="field wide"><span>描述</span><textarea name="description">${esc(cloth?.description || "")}</textarea></label>
        <div class="field wide">
          <span class="check-label">怎么收</span>
          <div class="checks">
            <label class="choice"><input type="radio" name="store" value="fold" ${(cloth?.store || "fold") === "fold" ? "checked" : ""}> 折叠</label>
            <label class="choice"><input type="radio" name="store" value="hang" ${cloth?.store === "hang" ? "checked" : ""}> 挂起</label>
          </div>
          <p class="hint">规划只用选中的那种体积。折叠的放进叠放空间，挂起的放进悬挂空间。</p>
        </div>
        <div class="field wide dim-block" data-store-panel="fold">
          <span>折叠后的尺寸（厘米） <strong data-volume="fold"></strong></span>
          <div class="dims-grid">
            <label>长 <input name="fold_length" data-dim type="number" min="0.1" step="0.1" value="${cloth?.fold_length ?? defaults.fold_length}"></label>
            <label>宽 <input name="fold_width" data-dim type="number" min="0.1" step="0.1" value="${cloth?.fold_width ?? defaults.fold_width}"></label>
            <label>厚 <input name="fold_thickness" data-dim type="number" min="0.1" step="0.1" value="${cloth?.fold_thickness ?? defaults.fold_thickness}"></label>
          </div>
        </div>
        <div class="field wide dim-block" data-store-panel="hang">
          <span>挂起后的尺寸（厘米） <strong data-volume="hang"></strong></span>
          <div class="dims-grid">
            <label>长 <input name="hang_length" data-dim type="number" min="0.1" step="0.1" value="${cloth?.hang_length ?? defaults.hang_length}"></label>
            <label>宽 <input name="hang_width" data-dim type="number" min="0.1" step="0.1" value="${cloth?.hang_width ?? defaults.hang_width}"></label>
            <label>厚 <input name="hang_thickness" data-dim type="number" min="0.1" step="0.1" value="${cloth?.hang_thickness ?? defaults.hang_thickness}"></label>
          </div>
          <p class="hint">按挂在衣架上占的长、宽、厚算体积。</p>
        </div>
        <div class="field wide"><button type="button" class="btn quiet" data-action="use-defaults">改回这类的默认尺寸</button></div>
        <label class="field"><span>所在空间</span><select name="space_id">${spaceOptions(cloth?.space_id)}</select></label>
        <label class="choice wide"><input name="placement_locked" type="checkbox" ${cloth?.placement_locked ? "checked" : ""} ${cloth?.space_id ? "" : "disabled"}> 固定在这个位置，重新规划时不动它</label>
      </div>
      <div class="dialog-actions">${remove}<span class="spacer"></span>
        <button type="button" class="btn quiet" data-action="close-dialog">取消</button>
        <button type="submit" class="btn">保存</button>
      </div>
    </form>`;
}

function spaceFormHtml(space) {
  const seasons = space ? space.seasons : [...SEASONS];
  const selectedCats = space ? space.categories : state.categories.map((item) => item.name);
  const title = space ? "修改这个空间" : "加一个空间";
  const kind = space?.kind || "stack";
  const role = space?.role || "any";
  const cats = state.categories.map((item) => {
    const on = selectedCats.includes(item.name) ? "checked" : "";
    return `<label><input type="checkbox" name="categories" value="${esc(item.name)}" ${on}> ${esc(item.name)}</label>`;
  }).join("");
  const remove = space ? `<button type="button" class="btn danger" data-action="delete-space" data-id="${space.id}">删除</button>` : `<span></span>`;
  return `
    <form id="space-form" class="dialog-body" data-id="${space ? space.id : ""}">
      <div class="dialog-head"><h2 id="space-dialog-title">${title}</h2></div>
      <p class="form-error"></p>
      <div class="form-grid">
        <label class="field wide"><span>名称</span><input name="name" type="text" value="${esc(space?.name || "")}"></label>
        <div class="field wide">
          <span class="check-label">这个空间用来</span>
          <div class="checks">
            <label class="choice"><input type="radio" name="role" value="in_season" ${role === "in_season" ? "checked" : ""}> 当季常穿</label>
            <label class="choice"><input type="radio" name="role" value="off_season" ${role === "off_season" ? "checked" : ""}> 换季收纳</label>
            <label class="choice"><input type="radio" name="role" value="any" ${role === "any" ? "checked" : ""}> 不限</label>
          </div>
          <p class="hint">当季衣服优先放进当季常穿。换季衣服优先放进换季收纳。不限的空间两边都能用，但排在后面。</p>
        </div>
        <div class="field wide">
          <span class="check-label">怎么放</span>
          <div class="checks">
            <label class="choice"><input type="radio" name="kind" value="stack" ${kind === "stack" ? "checked" : ""}> 叠放</label>
            <label class="choice"><input type="radio" name="kind" value="hang" ${kind === "hang" ? "checked" : ""}> 悬挂</label>
          </div>
          <p class="hint">悬挂空间只收挂起的衣服，叠放空间只收折叠的衣服。</p>
        </div>
        <div class="field wide">
          <span>内径（厘米）</span>
          <div class="dims-grid">
            <label>长 <input name="length_cm" type="number" min="0.1" step="0.1" value="${space?.length_cm ?? ""}"></label>
            <label>宽 <input name="width_cm" type="number" min="0.1" step="0.1" value="${space?.width_cm ?? ""}"></label>
            <label>高 <input name="height_cm" type="number" min="0.1" step="0.1" value="${space?.height_cm ?? ""}"></label>
          </div>
          <label class="field"><span>能用上的比例</span><input name="fill_ratio" type="number" min="0.05" max="1" step="0.05" value="${space?.fill_ratio ?? 0.7}"></label>
          <p class="hint">1 表示塞满，0.7 表示留出三成空隙。可用体积 = 长 × 宽 × 高 × 比例。悬挂和叠放都这样算。</p>
        </div>
        <div class="field wide"><span class="check-label">收哪些季节</span><div class="checks">${seasonChecks(seasons)}</div></div>
        <div class="field wide"><span class="check-label">收哪些类别</span><div class="checks">${cats}</div></div>
        <label class="field"><span>先后（数字小的先放）</span><input name="sort_order" type="number" step="1" value="${space?.sort_order ?? 0}"></label>
        <label class="field wide"><span>备注</span><input name="note" type="text" value="${esc(space?.note || "")}"></label>
      </div>
      <p class="hint">衣柜如果又有挂杆又有格子，请分成两个空间。</p>
      <div class="dialog-actions">${remove}<span class="spacer"></span>
        <button type="button" class="btn quiet" data-action="close-dialog">取消</button>
        <button type="submit" class="btn">保存</button>
      </div>
    </form>`;
}

function openClothes(id) {
  const cloth = id ? state.clothes.find((item) => item.id === id) : null;
  const dialog = document.getElementById("clothes-dialog");
  dialog.innerHTML = clothesFormHtml(cloth);
  dialog.setAttribute("aria-labelledby", "clothes-dialog-title");
  if (cloth) dialog.querySelector("form").dataset.dimsTouched = "1";
  dialog.showModal();
  refreshStoreChoice(dialog.querySelector("form"));
  dialog.querySelector("[name=name]").focus();
}

function openSpace(id) {
  const space = id ? state.spaces.find((item) => item.id === id) : null;
  const dialog = document.getElementById("space-dialog");
  dialog.innerHTML = spaceFormHtml(space);
  dialog.setAttribute("aria-labelledby", "space-dialog-title");
  dialog.showModal();
  dialog.querySelector("[name=name]").focus();
}

function askConfirm(message) {
  const dialog = document.getElementById("confirm-dialog");
  dialog.querySelector("[data-confirm-text]").textContent = message;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", function onClose() {
      dialog.removeEventListener("close", onClose);
      resolve(dialog.returnValue === "yes");
    });
  });
}

async function reload(options = {}) {
  const [clothes, spaces, categories, settings, summary] = await Promise.all([
    api("/api/clothes"),
    api("/api/spaces"),
    api("/api/categories"),
    api("/api/settings"),
    api("/api/summary"),
  ]);
  state.clothes = clothes.clothes;
  state.spaces = spaces.spaces;
  state.categories = categories.categories;
  state.settings = settings.settings;
  state.summary = summary.summary;
  state.loadError = "";
  render(options);
}

async function afterWrite(text, type = "ok") {
  state.plan = null;
  state.notice = text;
  state.noticeType = type;
  state.loadError = "";
  await reload({ keepScroll: true });
}

function clothesPayload(form) {
  const category = form.category.value === "__new__" ? form.new_category.value.trim() : form.category.value;
  return {
    name: form.name.value,
    category,
    seasons: [...form.querySelectorAll("[name=seasons]:checked")].map((input) => input.value),
    purchase_date: form.purchase_date.value,
    purchase_price: form.purchase_price.value,
    brand: form.brand.value,
    color: form.color.value,
    description: form.description.value,
    fold_length: form.fold_length.value,
    fold_width: form.fold_width.value,
    fold_thickness: form.fold_thickness.value,
    hang_length: form.hang_length.value,
    hang_width: form.hang_width.value,
    hang_thickness: form.hang_thickness.value,
    store: form.querySelector("input[name=store]:checked").value,
    space_id: form.space_id.value ? Number(form.space_id.value) : null,
    placement_locked: form.placement_locked.checked,
  };
}

async function saveClothes(form) {
  const errBox = form.querySelector(".form-error");
  errBox.textContent = "";
  const payload = clothesPayload(form);
  if (!payload.name.trim()) { errBox.textContent = "请填写名称"; return; }
  if (!payload.category) { errBox.textContent = "请填写类别"; return; }
  if (!payload.seasons.length) { errBox.textContent = "请至少选一个季节"; return; }
  const dimsOk = ["fold_length", "fold_width", "fold_thickness", "hang_length", "hang_width", "hang_thickness"]
    .every((key) => Number(payload[key]) > 0);
  if (!dimsOk) { errBox.textContent = "折叠和挂起的长、宽、厚都要大于 0"; return; }
  const id = form.dataset.id;
  try {
    form.querySelector("[type=submit]").disabled = true;
    const data = await api(id ? `/api/clothes/${id}` : "/api/clothes", {
      method: id ? "PATCH" : "POST",
      body: payload,
    });
    form.closest("dialog").close();
    let notice = id ? "已保存。" : `已记下 ${data.clothes.code}。`;
    const type = data.category_created ? "warn" : "ok";
    if (data.category_created) {
      notice += ` 新类别「${payload.category}」还没有空间接收，到空间里勾上它。`;
    }
    await afterWrite(notice, type);
  } catch (err) {
    errBox.textContent = err.message;
    const button = form.querySelector("[type=submit]");
    if (button) button.disabled = false;
  }
}

function spacePayload(form) {
  return {
    name: form.name.value,
    kind: form.querySelector("input[name=kind]:checked").value,
    length_cm: form.length_cm.value,
    width_cm: form.width_cm.value,
    height_cm: form.height_cm.value,
    fill_ratio: form.fill_ratio.value,
    seasons: [...form.querySelectorAll("[name=seasons]:checked")].map((input) => input.value),
    categories: [...form.querySelectorAll("[name=categories]:checked")].map((input) => input.value),
    role: form.querySelector("input[name=role]:checked").value,
    sort_order: form.sort_order.value,
    note: form.note.value,
  };
}

async function saveSpace(form) {
  const errBox = form.querySelector(".form-error");
  errBox.textContent = "";
  const payload = spacePayload(form);
  if (!payload.name.trim()) { errBox.textContent = "请填写名称"; return; }
  if (!payload.seasons.length) { errBox.textContent = "请至少选一个季节"; return; }
  if (!payload.categories.length) { errBox.textContent = "请至少选一个类别"; return; }
  if (!(Number(payload.length_cm) > 0 && Number(payload.width_cm) > 0 && Number(payload.height_cm) > 0)) {
    errBox.textContent = "请填写长、宽、高";
    return;
  }
  const id = form.dataset.id;
  try {
    form.querySelector("[type=submit]").disabled = true;
    await api(id ? `/api/spaces/${id}` : "/api/spaces", {
      method: id ? "PATCH" : "POST",
      body: payload,
    });
    form.closest("dialog").close();
    await afterWrite(id ? "空间已保存。" : "空间已加上。");
  } catch (err) {
    errBox.textContent = err.message;
    const button = form.querySelector("[type=submit]");
    if (button) button.disabled = false;
  }
}

async function removeClothes(id) {
  const cloth = state.clothes.find((item) => item.id === id);
  if (!cloth) return;
  const ok = await askConfirm(`删除 ${cloth.code} ${cloth.name}？这件衣服会从清单里去掉。`);
  if (!ok) return;
  await api(`/api/clothes/${id}`, { method: "DELETE" });
  document.getElementById("clothes-dialog").close();
  await afterWrite("已删除。");
}

async function removeSpace(id) {
  const space = state.spaces.find((item) => item.id === id);
  if (!space) return;
  const ok = await askConfirm(`删除「${space.name}」？里面的衣服会变成未安置，衣服本身还在。`);
  if (!ok) return;
  await api(`/api/spaces/${id}`, { method: "DELETE" });
  document.getElementById("space-dialog").close();
  await afterWrite("空间已删除，里面的衣服改为未安置。");
}

async function previewPlan() {
  state.busy = "preview";
  state.notice = "";
  state.loadError = "";
  render({ keepScroll: true });
  try {
    const data = await api("/api/plan/preview", { method: "POST", body: {} });
    state.plan = data.plan;
    state.notice = "这是预览。确认并保存之后，位置才会改。";
    state.noticeType = "ok";
  } catch (err) {
    state.loadError = err.message;
  } finally {
    state.busy = "";
    render({ keepScroll: true });
  }
}

async function applyPlan() {
  if (!state.plan) return;
  state.busy = "apply";
  render({ keepScroll: true });
  try {
    await api("/api/plan/apply", {
      method: "POST",
      body: {
        items: state.plan.items.map((item) => ({
          id: item.id,
          space_id: item.space_id,
          placement_locked: item.locked || item.placement_locked,
        })),
      },
    });
    state.plan = null;
    state.notice = "位置已保存。";
    state.noticeType = "ok";
    state.busy = "";
    await reload({ keepScroll: true });
  } catch (err) {
    state.busy = "";
    state.loadError = err.message;
    render({ keepScroll: true });
  }
}

async function onClick(event) {
  const button = event.target.closest("[data-action], [data-nav]");
  if (!button) return;
  if (button.dataset.nav) {
    setSection(button.dataset.nav);
    return;
  }
  const action = button.dataset.action;
  try {
    if (action === "new-clothes") openClothes(null);
    else if (action === "edit-clothes") openClothes(Number(button.dataset.id));
    else if (action === "new-space") openSpace(null);
    else if (action === "edit-space") openSpace(Number(button.dataset.id));
    else if (action === "close-dialog") button.closest("dialog").close();
    else if (action === "delete-clothes") await removeClothes(Number(button.dataset.id));
    else if (action === "delete-space") await removeSpace(Number(button.dataset.id));
    else if (action === "use-defaults") {
      const form = button.closest("form");
      delete form.dataset.dimsTouched;
      const name = form.category.value === "__new__" ? "" : form.category.value;
      applyDefaults(form, name);
    } else if (action === "clear-filters") {
      state.query = "";
      state.category = "";
      state.season = "";
      state.space = "";
      document.getElementById("find-q").value = "";
      render({ keepScroll: true });
    } else if (action === "find-code") {
      state.query = button.dataset.code;
      document.getElementById("find-q").value = state.query;
      state.category = "";
      state.season = "";
      state.space = "";
      setSection("clothes");
    } else if (action === "set-season") {
      await api("/api/settings", { method: "PATCH", body: { manual_season: button.dataset.season } });
      state.plan = null;
      const word = SEASON_WORD[button.dataset.season];
      state.notice = word
        ? `当前按${word}算。衣服还在原来的地方，要重新分配就去规划。`
        : "已改回按月份算。衣服还在原来的地方。";
      state.noticeType = "ok";
      await reload({ keepScroll: true });
    } else if (action === "preview-plan") await previewPlan();
    else if (action === "apply-plan") await applyPlan();
  } catch (err) {
    state.loadError = err.message;
    render({ keepScroll: true });
  }
}

function onChange(event) {
  const el = event.target;
  if (el.closest("dialog")) {
    const form = el.form;
    if (!form) return;
    if (el.name === "category" && form.id === "clothes-form") {
      form.querySelector("[data-new-category]").hidden = el.value !== "__new__";
      if (!form.dataset.dimsTouched) applyDefaults(form, el.value === "__new__" ? "" : el.value);
    }
    if (el.name === "space_id" && form.id === "clothes-form") {
      form.placement_locked.disabled = !el.value;
      if (!el.value) form.placement_locked.checked = false;
      else form.placement_locked.checked = true;
    }
    if (el.name === "store" && form.id === "clothes-form") refreshStoreChoice(form);
    return;
  }
  if (el.id === "filter-category") state.category = el.value;
  else if (el.id === "filter-season") state.season = el.value;
  else if (el.id === "filter-space") state.space = el.value;
  else if (el.dataset.action === "plan-space") {
    const item = state.plan.items.find((row) => row.id === Number(el.dataset.id));
    if (!item || item.locked) return;
    item.space_id = el.value ? Number(el.value) : null;
    const space = state.plan.spaces.find((row) => row.id === item.space_id);
    item.space_name = space ? space.name : "";
    item.placement_locked = item.space_id != null && item.space_id !== item.suggested_space_id;
    render({ keepScroll: true });
    return;
  } else return;
  render({ keepScroll: true });
}

function onInput(event) {
  const el = event.target;
  if (el.matches("[data-dim]") && el.form) {
    el.form.dataset.dimsTouched = "1";
    refreshStoreChoice(el.form);
  }
  if (el.id === "find-q") {
    state.query = el.value;
    if (state.section !== "clothes" && state.query.trim()) {
      state.section = "clothes";
      const next = "#clothes";
      if (location.hash !== next) {
        location.hash = next;
        return;
      }
    }
    render({ keepScroll: true });
  }
}

function onSubmit(event) {
  if (event.target.id === "find-form") {
    event.preventDefault();
    state.query = document.getElementById("find-q").value;
    if (state.section !== "clothes") setSection("clothes");
    else render({ keepScroll: true });
    return;
  }
  if (event.target.id === "clothes-form") {
    event.preventDefault();
    saveClothes(event.target);
  }
  if (event.target.id === "space-form") {
    event.preventDefault();
    saveSpace(event.target);
  }
}

function onHash() {
  const name = (location.hash || "#overview").slice(1);
  if (!SECTIONS.includes(name)) return;
  state.section = name;
  render();
}

async function init() {
  const name = (location.hash || "#overview").slice(1);
  if (SECTIONS.includes(name)) state.section = name;
  document.body.addEventListener("click", onClick);
  document.body.addEventListener("change", onChange);
  document.body.addEventListener("input", onInput);
  document.body.addEventListener("submit", onSubmit);
  window.addEventListener("hashchange", onHash);
  try {
    await reload();
  } catch (err) {
    state.loadError = err.message;
    render();
  }
}

init();
