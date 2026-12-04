import { CATEGORY_META_MAP, CATEGORY_METAS } from '../data/presets';
import type {
  ClothingCategory,
  PreferredMethod,
  Season,
} from '../types';
import { formatTodayISO } from './dateUtils';

const CATEGORY_KEYWORDS: Array<{ keywords: string[]; category: ClothingCategory }> = [
  { keywords: ['大衣', '风衣', '呢子', '毛呢', '双面呢', '羊绒大衣'], category: '大衣/风衣' },
  { keywords: ['羽绒', '棉服', '棉袄', '冲锋衣', '派克', '面包服'], category: '羽绒服/棉服' },
  { keywords: ['西装', '西服', '夹克', '外套', '风帽', '皮衣', '牛仔外套', '开衫外套'], category: '西装/外套' },
  { keywords: ['连衣裙', '长裙', '礼服裙', '真丝裙', '吊带裙', '针织裙'], category: '连衣裙/长裙' },
  { keywords: ['衬衫', '衬衣', '雪纺', 'polo', '法式上衣'], category: '衬衫/雪纺' },
  { keywords: ['西裤', '垂感裤', '西装裤', '阔腿裤', '烟管裤'], category: '西裤/垂感裤' },
  { keywords: ['毛衣', '针织', '羊绒衫', '羊毛衫', '打底毛衣', '开衫'], category: '针织衫/毛衣' },
  { keywords: ['卫衣', '帽衫', '运动衫', '摇粒绒'], category: '卫衣/运动衫' },
  { keywords: ['t恤', '短袖', '打底衫', '背心', '吊带', 'tee'], category: 'T恤/打底衫' },
  { keywords: ['牛仔', '长裤', '休闲裤', '工装裤', '运动裤', '束脚裤', '瑜伽裤'], category: '牛仔裤/长裤' },
  { keywords: ['半身裙', '短裙', '百褶裙', '短裤', 'a字裙'], category: '半身裙/短裤' },
  { keywords: ['家居服', '睡衣', '内衣', '保暖', '秋衣', '秋裤', '袜'], category: '家居服/贴身衣物' },
  { keywords: ['包', '围巾', '帽子', '披肩', '配饰', '腰带', '丝巾'], category: '包袋/围巾配饰' },
];

const BRAND_PATTERNS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /优衣库|uniqlo\s*u|uniqlo/i, canonical: 'UNIQLO' },
  { pattern: /无印良品|muji/i, canonical: 'MUJI' },
  { pattern: /\bzara\b/i, canonical: 'ZARA' },
  { pattern: /\bcos\b/i, canonical: 'COS' },
  { pattern: /波司登|bosideng/i, canonical: '波司登' },
  { pattern: /鄂尔多斯|erdos/i, canonical: '鄂尔多斯' },
  { pattern: /massimo\s*dutti/i, canonical: 'Massimo Dutti' },
  { pattern: /\btheory\b/i, canonical: 'Theory' },
  { pattern: /icicle|之禾/i, canonical: 'ICICLE 之禾' },
  { pattern: /\bedition\b/i, canonical: 'Edition' },
  { pattern: /mo&co/i, canonical: 'MO&Co.' },
  { pattern: /江南布衣|jnby/i, canonical: 'JNBY' },
  { pattern: /\bur\b|urban\s*revivo/i, canonical: 'UR' },
  { pattern: /太平鸟|peacebird/i, canonical: '太平鸟' },
  { pattern: /nike|耐克/i, canonical: 'Nike' },
  { pattern: /adidas|阿迪达斯/i, canonical: 'Adidas' },
  { pattern: /lululemon|露露乐蒙/i, canonical: 'Lululemon' },
  { pattern: /始祖鸟|arc'?teryx/i, canonical: '始祖鸟' },
  { pattern: /北面|the\s*north\s*face|\btnf\b/i, canonical: 'The North Face' },
  { pattern: /迪卡侬|decathlon/i, canonical: '迪卡侬' },
  { pattern: /levi'?s/i, canonical: "Levi's" },
  { pattern: /内外|neiwai/i, canonical: 'NEIWAI' },
  { pattern: /蕉内|bananain/i, canonical: '蕉内' },
  { pattern: /ralph\s*lauren|拉夫劳伦/i, canonical: 'Ralph Lauren' },
  { pattern: /max\s*mara/i, canonical: 'Max Mara' },
  { pattern: /sandro/i, canonical: 'Sandro' },
  { pattern: /maje/i, canonical: 'Maje' },
  { pattern: /acne\s*studios/i, canonical: 'Acne Studios' },
  { pattern: /雪中飞/i, canonical: '雪中飞' },
  { pattern: /高梵/i, canonical: '高梵' },
  { pattern: /champion/i, canonical: 'Champion' },
];

const COLOR_RULES: Array<{ keywords: string[]; color: string }> = [
  { keywords: ['藏青', '深蓝', '海军蓝', '墨蓝'], color: '藏青' },
  { keywords: ['雾霾蓝', '浅蓝', '天蓝', '牛仔蓝', '水洗蓝', '复古蓝', '蓝'], color: '雾霾蓝' },
  { keywords: ['象牙白', '米白', '乳白', '纯白', '白'], color: '象牙白' },
  { keywords: ['燕麦', '杏色', '米色', '奶白', '卡其'], color: '燕麦米' },
  { keywords: ['驼色', '焦糖', '咖啡', '棕色', '深棕', '栗色', '咖色'], color: '驼色' },
  { keywords: ['橄榄绿', '军绿', '墨绿', '牛油果', '豆绿', '绿'], color: '橄榄绿' },
  { keywords: ['酒红', '勃艮第', '暗红', '砖红', '红', '粉'], color: '酒红' },
  { keywords: ['浅灰', '银灰', '麻灰', '花灰', '灰色', '灰'], color: '浅灰' },
  { keywords: ['炭黑', '纯黑', '黑'], color: '炭黑' },
];

const CN_NUMERALS: Record<string, number> = {
  零: 0,
  一: 1,
  两: 2,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function parseChineseOrDigitNumber(s: string): number | null {
  if (/^\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (s in CN_NUMERALS) return CN_NUMERALS[s];
  return null;
}

export function inferCategoryFromText(text: string): ClothingCategory {
  const lower = text.toLowerCase();
  for (const meta of CATEGORY_METAS) {
    if (lower.includes(meta.category.toLowerCase())) {
      return meta.category;
    }
  }
  for (const entry of CATEGORY_KEYWORDS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.category;
    }
  }
  return '其他';
}

export function inferColorFromText(text: string): string {
  for (const rule of COLOR_RULES) {
    if (rule.keywords.some((kw) => text.includes(kw))) {
      return rule.color;
    }
  }
  return '炭黑';
}

export function inferBrandFromText(text: string): string | undefined {
  for (const b of BRAND_PATTERNS) {
    if (b.pattern.test(text)) {
      return b.canonical;
    }
  }
  return undefined;
}

export function inferSeasonFromText(
  text: string,
  category: ClothingCategory
): Season {
  if (text.includes('四季') || text.includes('全年')) return '四季';
  if (text.includes('冬') || text.includes('羽绒') || text.includes('羊绒')) {
    return '冬';
  }
  if (text.includes('夏') || text.includes('短袖') || text.includes('短裤')) {
    return '夏';
  }
  if (text.includes('春')) return '春';
  if (text.includes('秋')) return '秋';

  if (category === '羽绒服/棉服' || category === '大衣/风衣' || category === '针织衫/毛衣') {
    return '冬';
  }
  if (category === 'T恤/打底衫' || category === '连衣裙/长裙') {
    return '夏';
  }
  return '四季';
}

export function inferVolumeAdjustment(
  text: string,
  baseVolumeL: number
): number {
  let vol = baseVolumeL;
  if (/长款|超长|过膝|厚实|重磅|加绒|加厚/.test(text)) {
    vol += 2;
  } else if (/短款|轻薄|超薄|便携|可压缩/.test(text)) {
    vol = Math.max(1.5, vol - 2);
  }
  return Math.round(vol * 10) / 10;
}

/**
 * Extract purchase date from rich natural language or standard formats.
 * Supports: 2022-11-12, 2022.11.12, 21年10月, 去年双十一, 三年前, 前天, 2023年秋天, 618, etc.
 */
export function extractDateFromNaturalText(
  text: string,
  referenceDate: Date = new Date()
): { date: string; matchedText: string | null } {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  // 1. Standard YYYY-MM-DD / YYYY.MM.DD / YYYY年MM月DD日
  const fullDateRe =
    /(?:^|[^\d])(20\d{2}|199\d)[./\-年](\d{1,2})(?:[./\-月](\d{1,2})[日号]?)?(?!\d)/;
  const fullMatch = fullDateRe.exec(text);
  if (fullMatch) {
    const y = Number(fullMatch[1]);
    const mo = Number(fullMatch[2]);
    const d = fullMatch[3] ? Number(fullMatch[3]) : 15;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return {
        date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        matchedText: fullMatch[0].trim(),
      };
    }
  }

  // 2. Short year e.g. 21年10月 / 22年双十一 / 23年夏天
  const shortYearMatch = /(?:^|[^\d])(\d{2})年(?:(\d{1,2})月(?:(\d{1,2})[日号]?)?|双十一|双11|双十二|双12|618|春|夏|秋|冬)?/.exec(
    text
  );
  if (shortYearMatch) {
    const yy = Number(shortYearMatch[1]);
    const y = yy >= 90 ? 1900 + yy : 2000 + yy;
    const raw = shortYearMatch[0];
    if (shortYearMatch[2]) {
      const mo = Number(shortYearMatch[2]);
      const d = shortYearMatch[3] ? Number(shortYearMatch[3]) : 15;
      if (mo >= 1 && mo <= 12) {
        return {
          date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
          matchedText: raw.trim(),
        };
      }
    }
    if (/双十一|双11/.test(raw)) {
      return { date: `${y}-11-11`, matchedText: raw.trim() };
    }
    if (/双十二|双12/.test(raw)) {
      return { date: `${y}-12-12`, matchedText: raw.trim() };
    }
    if (/618/.test(raw)) {
      return { date: `${y}-06-18`, matchedText: raw.trim() };
    }
    if (raw.includes('春')) return { date: `${y}-04-01`, matchedText: raw.trim() };
    if (raw.includes('夏')) return { date: `${y}-07-01`, matchedText: raw.trim() };
    if (raw.includes('秋')) return { date: `${y}-10-01`, matchedText: raw.trim() };
    if (raw.includes('冬')) return { date: `${y}-12-01`, matchedText: raw.trim() };
    return { date: `${y}-06-01`, matchedText: raw.trim() };
  }

  // 3. Relative N years ago: "3年前", "三年前", "3年半前"
  const yearsAgoMatch = /([一二两三四五六七八九十]|\d+(?:\.\d+)?)\s*年(半)?前/.exec(
    text
  );
  if (yearsAgoMatch) {
    const baseNum = parseChineseOrDigitNumber(yearsAgoMatch[1]);
    if (baseNum !== null) {
      const monthsBack = Math.round((baseNum + (yearsAgoMatch[2] ? 0.5 : 0)) * 12);
      const d = new Date(ref);
      d.setMonth(d.getMonth() - monthsBack);
      return { date: formatTodayISO(d), matchedText: yearsAgoMatch[0] };
    }
  }

  // 4. Relative months ago: "半年前", "3个月前", "上个月"
  if (/半年前/.test(text)) {
    const d = new Date(ref);
    d.setMonth(d.getMonth() - 6);
    return { date: formatTodayISO(d), matchedText: '半年前' };
  }
  const monthsAgoMatch = /([一二两三四五六七八九十]|\d+)\s*个月前/.exec(text);
  if (monthsAgoMatch) {
    const m = parseChineseOrDigitNumber(monthsAgoMatch[1]);
    if (m !== null) {
      const d = new Date(ref);
      d.setMonth(d.getMonth() - m);
      return { date: formatTodayISO(d), matchedText: monthsAgoMatch[0] };
    }
  }
  if (/上个月|上月/.test(text)) {
    const d = new Date(ref);
    d.setMonth(d.getMonth() - 1);
    return { date: formatTodayISO(d), matchedText: '上个月' };
  }

  // 5. Relative named years: 今年 / 去年 / 前年 / 大前年 (+ festival/season)
  const relYearMatch = /(大前年|前年|去年|今年)(?:(\d{1,2})月(?:(\d{1,2})[日号]?)?|双十一|双11|双十二|双12|618|春天|春季|春|夏天|夏季|夏|秋天|秋季|秋|冬天|冬季|冬)?/.exec(
    text
  );
  if (relYearMatch) {
    const offset =
      relYearMatch[1] === '今年'
        ? 0
        : relYearMatch[1] === '去年'
          ? 1
          : relYearMatch[1] === '前年'
            ? 2
            : 3;
    const y = ref.getFullYear() - offset;
    const raw = relYearMatch[0];
    if (relYearMatch[2]) {
      const mo = Number(relYearMatch[2]);
      const d = relYearMatch[3] ? Number(relYearMatch[3]) : 15;
      return {
        date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        matchedText: raw,
      };
    }
    if (/双十一|双11/.test(raw)) return { date: `${y}-11-11`, matchedText: raw };
    if (/双十二|双12/.test(raw)) return { date: `${y}-12-12`, matchedText: raw };
    if (/618/.test(raw)) return { date: `${y}-06-18`, matchedText: raw };
    if (raw.includes('春')) return { date: `${y}-04-01`, matchedText: raw };
    if (raw.includes('夏')) return { date: `${y}-07-01`, matchedText: raw };
    if (raw.includes('秋')) return { date: `${y}-10-01`, matchedText: raw };
    if (raw.includes('冬')) return { date: `${y}-12-01`, matchedText: raw };
    return { date: `${y}-06-01`, matchedText: raw };
  }

  // 6. Days ago
  if (/今天|刚刚|刚买|刚入/.test(text)) {
    return { date: formatTodayISO(ref), matchedText: '今天' };
  }
  if (/昨天/.test(text)) {
    const d = new Date(ref);
    d.setDate(d.getDate() - 1);
    return { date: formatTodayISO(d), matchedText: '昨天' };
  }
  if (/前天/.test(text)) {
    const d = new Date(ref);
    d.setDate(d.getDate() - 2);
    return { date: formatTodayISO(d), matchedText: '前天' };
  }

  // 7. Just 4-digit year e.g. "2022年买的"
  const yearOnlyMatch = /(?:^|[^\d])(20\d{2})年?/.exec(text);
  if (yearOnlyMatch) {
    return {
      date: `${yearOnlyMatch[1]}-06-01`,
      matchedText: yearOnlyMatch[0].trim(),
    };
  }

  return { date: formatTodayISO(ref), matchedText: null };
}

/**
 * Extract price from natural language or order copy.
 */
function extractPriceFromText(text: string): {
  price: number | null;
  matchedText: string | null;
} {
  // Explicit currency markers first: ¥459, 399元, 1200块, 实付款 599
  const explicit =
    /(?:实付款|实付|价格|单价|花了?|价值|¥|￥)\s*[:：]?\s*(\d{1,6}(?:\.\d{1,2})?)\s*[元块]?|(\d{1,6}(?:\.\d{1,2})?)\s*[元块]/.exec(
      text
    );
  if (explicit) {
    const numStr = explicit[1] ?? explicit[2];
    return { price: Number(numStr), matchedText: explicit[0] };
  }
  return { price: null, matchedText: null };
}

export interface ParsedDraftRow {
  name: string;
  category: ClothingCategory;
  price: number;
  purchaseDate: string;
  volumeL: number;
  preferredMethod: PreferredMethod;
  season: Season;
  color: string;
  brand?: string;
  notes?: string;
  confidenceHints?: string[];
}

/**
 * Parse a single natural-language sentence or structured line into a clothing draft.
 * Works on sentences like:
 *   "去年双十一在优衣库花399买了件藏青羊绒毛衣"
 *   "2021年秋天ZARA卡其色风衣1200元"
 */
export function parseSingleNaturalSentence(
  rawLine: string,
  referenceDate: Date = new Date()
): ParsedDraftRow | null {
  const trimmed = rawLine.trim();
  if (!trimmed) return null;

  // Check if it looks like a delimited CSV/Tab line first
  const delimitedTokens = trimmed
    .split(/[\t,，|]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (delimitedTokens.length >= 3) {
    return parseDelimitedTokens(delimitedTokens, trimmed, referenceDate);
  }

  // Natural language extraction
  let working = trimmed;
  const hints: string[] = [];

  // Date
  const dateRes = extractDateFromNaturalText(working, referenceDate);
  if (dateRes.matchedText) {
    working = working.replace(dateRes.matchedText, ' ');
    hints.push(`识别日期 ${dateRes.date}`);
  }

  // Price
  let { price, matchedText: priceMatched } = extractPriceFromText(working);
  if (priceMatched) {
    working = working.replace(priceMatched, ' ');
  } else {
    // Fallback: standalone number not looking like a 4-digit year
    const bareNum = /(?:^|\s)(\d{2,5}(?:\.\d{1,2})?)(?=\s|$)/.exec(working);
    if (bareNum) {
      const val = Number(bareNum[1]);
      if (!(val >= 1995 && val <= 2035)) {
        price = val;
        working = working.replace(bareNum[0], ' ');
      }
    }
  }
  if (price !== null) hints.push(`识别价格 ¥${price}`);

  // Volume if explicit e.g. "12L"
  let explicitVol: number | null = null;
  const volMatch = /(\d+(?:\.\d+)?)\s*[lL升]/.exec(working);
  if (volMatch) {
    explicitVol = Number(volMatch[1]);
    working = working.replace(volMatch[0], ' ');
  }

  // Storage method hints
  let explicitMethod: PreferredMethod | null = null;
  if (/挂衣|悬挂|只能挂|不能折|不可折叠|防皱/.test(working)) {
    explicitMethod = 'hang';
  } else if (/叠衣|折叠|叠放|卷叠|可压缩/.test(working)) {
    explicitMethod = 'fold';
  } else if (/挂叠皆可|都可以/.test(working)) {
    explicitMethod = 'either';
  }

  // Brand, Category, Color, Season from full text
  const brand = inferBrandFromText(trimmed);
  const category = inferCategoryFromText(trimmed);
  const color = inferColorFromText(trimmed);
  const season = inferSeasonFromText(trimmed, category);
  const meta = CATEGORY_META_MAP[category];

  // Clean filler words to craft a tidy garment name
  let cleanName = working
    .replace(/(?:在|从|于|买了|购入|买了件|买了条|买了双|入了一件|入手|买了|大概|大约|左右|一共|花费|实付款|的|一件|一条|件|条|大概)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanName || cleanName.length < 2) {
    cleanName = `${color !== '炭黑' ? color : ''}${brand ? `${brand} ` : ''}${
      category.split('/')[0]
    }`;
  }

  const volumeL = explicitVol ?? inferVolumeAdjustment(trimmed, meta.defaultVolumeL);

  return {
    name: cleanName,
    category,
    price: price ?? 0,
    purchaseDate: dateRes.date,
    volumeL,
    preferredMethod: explicitMethod ?? meta.defaultMethod,
    season,
    color,
    brand,
    confidenceHints: hints,
  };
}

function parseDelimitedTokens(
  tokens: string[],
  fullLine: string,
  referenceDate: Date
): ParsedDraftRow | null {
  let name = '';
  let category: ClothingCategory | null = null;
  let price: number | null = null;
  let purchaseDate: string | null = null;
  let method: PreferredMethod | null = null;
  let volumeL: number | null = null;
  let season: Season | null = null;
  const extraNotes: string[] = [];

  for (const token of tokens) {
    const dateRes = extractDateFromNaturalText(token, referenceDate);
    if (dateRes.matchedText && !purchaseDate) {
      purchaseDate = dateRes.date;
      continue;
    }

    if (token === '挂衣' || token === '悬挂' || token === '挂') {
      method = 'hang';
      continue;
    }
    if (token === '叠衣' || token === '折叠' || token === '叠') {
      method = 'fold';
      continue;
    }
    if (token === '挂叠皆可' || token === '都可以') {
      method = 'either';
      continue;
    }

    if (
      token === '春' ||
      token === '夏' ||
      token === '秋' ||
      token === '冬' ||
      token === '四季'
    ) {
      season = token;
      continue;
    }

    const exactCat = CATEGORY_METAS.find((m) => m.category === token);
    if (exactCat && !category) {
      category = exactCat.category;
      continue;
    }

    const volMatch = /^(\d+(?:\.\d+)?)\s*[lL升]$/.exec(token);
    if (volMatch && volumeL === null) {
      volumeL = Number(volMatch[1]);
      continue;
    }

    const priceClean = token.replace(/[¥￥元块]/g, '');
    if (/^\d+(?:\.\d+)?$/.test(priceClean)) {
      const val = Number(priceClean);
      if (price === null) {
        price = val;
      } else if (volumeL === null && val <= 40) {
        volumeL = val;
      }
      continue;
    }

    if (!name) {
      name = token;
    } else if (
      !category &&
      CATEGORY_KEYWORDS.some((k) =>
        k.keywords.some((kw) => token.toLowerCase().includes(kw))
      )
    ) {
      category = inferCategoryFromText(token);
    } else {
      extraNotes.push(token);
    }
  }

  if (!name) return null;
  const resolvedCategory = category ?? inferCategoryFromText(fullLine);
  const meta = CATEGORY_META_MAP[resolvedCategory];

  return {
    name,
    category: resolvedCategory,
    price: price ?? 0,
    purchaseDate: purchaseDate ?? formatTodayISO(referenceDate),
    volumeL: volumeL ?? inferVolumeAdjustment(fullLine, meta.defaultVolumeL),
    preferredMethod: method ?? meta.defaultMethod,
    season: season ?? inferSeasonFromText(fullLine, resolvedCategory),
    color: inferColorFromText(fullLine),
    brand: inferBrandFromText(fullLine),
    notes: extraNotes.length > 0 ? extraNotes.join(' · ') : undefined,
  };
}

/**
 * Parse arbitrary user input:
 * 1) Multi-sentence natural language ("去年双十一399买了件优衣库毛衣，还有21年秋天1200买的ZARA风衣")
 * 2) Copied Taobao/JD e-commerce order text blocks
 * 3) CSV / Excel / Tab-separated lines
 */
export function parseBatchTextToDrafts(
  rawText: string,
  referenceDate: Date = new Date()
): ParsedDraftRow[] {
  const cleanedText = rawText.trim();
  if (!cleanedText) return [];

  // Detect if user pasted an e-commerce order block (contains order noise words)
  const looksLikeOrderDump =
    /实付款|交易成功|已签收|确认收货|颜色分类|订单编号|官方旗舰店/.test(cleanedText);

  if (looksLikeOrderDump) {
    return parseEcommerceOrderDump(cleanedText, referenceDate);
  }

  // Split by newlines, Chinese/English semicolons, or natural connectors like "还有"/"另外"/"以及"
  const segments = cleanedText
    .split(/\r?\n|[；;]+|(?:\s*(?:还有|另外|以及|再加一件)\s*)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  const drafts: ParsedDraftRow[] = [];
  for (const seg of segments) {
    if (
      (seg.includes('名称') || seg.includes('衣物')) &&
      (seg.includes('价格') || seg.includes('日期'))
    ) {
      continue;
    }
    const parsed = parseSingleNaturalSentence(seg, referenceDate);
    if (parsed) drafts.push(parsed);
  }

  return drafts;
}

/**
 * Parse messy copied Taobao / JD / Pinduoduo / WeChat order text into clean garment rows.
 */
function parseEcommerceOrderDump(
  raw: string,
  referenceDate: Date
): ParsedDraftRow[] {
  // Split into blocks either by blank lines or before common order markers / dates
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        l &&
        !/^(?:交易成功|已签收|等待买家付款|查看物流|申请售后|再次购买|评价|确认收货|订单详情|官方旗舰店)$/.test(
          l
        )
    );

  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    const startsNewOrder =
      /^(?:20\d{2}[-./]\d{1,2}[-./]\d{1,2}|订单号|订单编号)/.test(line) &&
      current.length >= 2;
    if (startsNewOrder) {
      blocks.push(current);
      current = [line];
    } else {
      current.push(line);
      if (/实付款|实付/.test(line) && current.length >= 2) {
        blocks.push(current);
        current = [];
      }
    }
  }
  if (current.length > 0) blocks.push(current);

  const drafts: ParsedDraftRow[] = [];
  for (const block of blocks) {
    const joined = block.join(' ');
    const dateRes = extractDateFromNaturalText(joined, referenceDate);
    const priceRes = extractPriceFromText(joined);

    // Find best title line (usually longest descriptive line without 实付款/颜色分类/订单)
    const titleCandidate =
      block.find(
        (l) =>
          !/^(?:实付款|实付|颜色分类|尺码|20\d{2}[-./]|订单|共\d+件)/.test(l) &&
          l.length >= 4
      ) ?? block[0];

    const cleanTitle = titleCandidate
      .replace(/【[^】]*】|\[[^\]]*\]/g, '')
      .replace(/官方旗舰店|正品|包邮|秋冬新款|202\d新款/g, '')
      .trim()
      .slice(0, 32);

    if (!cleanTitle) continue;
    const category = inferCategoryFromText(joined);
    const meta = CATEGORY_META_MAP[category];

    drafts.push({
      name: cleanTitle,
      category,
      price: priceRes.price ?? 0,
      purchaseDate: dateRes.date,
      volumeL: inferVolumeAdjustment(joined, meta.defaultVolumeL),
      preferredMethod: meta.defaultMethod,
      season: inferSeasonFromText(joined, category),
      color: inferColorFromText(joined),
      brand: inferBrandFromText(joined),
    });
  }

  return drafts;
}

export function buildClothingCsvTemplate(): string {
  const header = '衣物名称,具体类型,购入价格,购入日期,收纳方式,占用容积L,季节,备注';
  const examples = [
    '黑色双面羊绒大衣,大衣/风衣,2499,2022-11-11,挂衣,12,冬,冬季常穿',
    '白色基础纯棉T恤,T恤/打底衫,99,2026-05-01,叠衣,2,夏,抽屉卷叠',
    '浅蓝直筒牛仔裤,牛仔裤/长裤,499,2023-03-18,叠衣,4,四季,购买超三年',
  ];
  return '\uFEFF' + [header, ...examples].join('\n');
}
