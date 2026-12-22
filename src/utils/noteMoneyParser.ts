import { roundMillion } from './budgetAmount';

export interface ParsedNoteMoneyItem {
  id: string;
  raw: string;
  amountMillion: number;
  absMillion: number;
  lineLabel: string;
  isSubBreakdown: boolean;
  includedByDefault: boolean;
  isCompoundOrVnd: boolean;
}

export interface NoteMoneyAnalysis {
  items: ParsedNoteMoneyItem[];
  includedCount: number;
  hasMixedSigns: boolean;
  hasNegativeOnly: boolean;
  netMillion: number;
  exactNetMillion: number;
  positiveMillion: number;
  expenseAbsMillion: number;
  shouldSuggest: boolean;
  shouldSuggestInlineExpense: boolean;
}

const NON_MONEY_DATE_RANGE_RE =
  /(?:^|[\s(,.;:[\]])(?:ngày|mùng|mồng|từ|tháng)\s*[:#.-]?\s*(\d{1,2}\s*[-–~]\s*\d{1,2})(?![a-zA-Z\dđĐà-ỹÀ-Ỹ.,])/gi;

const NON_MONEY_CONTEXT_BEFORE_RE =
  /(?:^|[\s(,.;:[\]])(?:ngày|mùng|mồng|sao\s+kê|hạn(?:\s+cuối)?|tháng|năm|quý|tuần|thứ|lần|số|tầng|lầu|phòng|quận|lô|mã|hđ|stk|tk|sđt|sdt|bước|top|căn|từ|đến|tới)\s*[:#.-]?\s*(\d+)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ.,]|\s*(?:k|ng|ngàn|ngan|tr|triệu|trieu|tỷ|ty|đ|vnd)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ]))/gi;

const NON_MONEY_COUNTER_AFTER_RE =
  /(?<![a-zA-Z\dđĐà-ỹÀ-Ỹ.])\d+(?:[.,]\d+)?\s*(?:thẻ|cái|chiếc|con|người|bé|cháu|tháng|năm|ngày|hôm|tuần|quý|giờ|tiếng|phút|ph|giây|lần|bữa|suất|hộp|lon|chai|gói|bịch|kg|ký|gam|lít|ml|cm|mm|km|tờ|cuốn|quyển|bộ|đôi|chục|phần|món|vé|chuyến|tầng|lầu|phòng|căn|%)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;

const DATE_RANGE_SLASH_RE = /\b\d{1,2}\s*[-–~]\s*\d{1,2}\s*\/\s*\d{1,2}(?:\s*\/\s*\d{2,4})?\b/g;
const DATE_SLASH_RANGE_RE = /\b\d{1,2}\/\d{1,2}\s*[-–~]\s*\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g;
const DATE_SLASH_RE = /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g;
const DATE_ISO_RE = /\b\d{4}-\d{1,2}-\d{1,2}\b/g;
const DATE_DMY_HYPHEN_RE = /\b\d{1,2}-\d{1,2}-\d{2,4}\b/g;
const TIME_H_RE =
  /\b\d{1,2}\s*(?:h|g|giờ)\s*\d{0,2}\s*(?:ph|p|phút|')?(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;
const TIME_COLON_RE = /\b\d{1,2}:\d{2}(?::\d{2})?\b/g;

const SUB_BREAKDOWN_PREFIX_RE =
  /(?<![a-zA-Z\dđĐà-ỹÀ-Ỹ])(?:trong\s+đó|gồm\s+có|bao\s+gồm|gồm|chi\s+tiết|riêng|cụ\s+thể|số\s+dư|so\s+du|sd(?:\s*cuối)?|balance)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/i;

const MULTIPLIER_EXPR_RE =
  /(?:([+-])\s*)?(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(k|ng|ngàn|ngan|tr|triệu|trieu|tỷ|ty|đ|d|vnd)?(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;

const COMPOUND_UNIT_RE =
  /(?:([+-])\s*)?(\d+)(tr|triệu|trieu|tỷ|ty)(\d+)(k|ng|ngàn|ngan)?(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;

const VND_GROUPED_RE =
  /(?:([+-])\s*)?(?:(\d{1,3}(?:\.\d{3})+)\s*(đ|d|vnd)|(\d{1,3}(?:,\d{3})+)(?:\s*(đ|d|vnd))?)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;

const STANDARD_UNIT_RE =
  /(?:([+-])\s*)?(\d+(?:\.\d+)?|\.\d+)(?:\s*(k|ng|ngàn|ngan|tr|triệu|trieu|tỷ|ty|đ|d|vnd)|(m))(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;

const BARE_MONEY_RE = /(?:([+-])\s*)?(\d+\.\d+|\.\d+|\d+)(?![a-zA-Z\d/.:])/g;

function roundSix(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1_000_000) / 1_000_000;
}

function unitScaleToMillion(unit: string): number {
  const u = unit.toLowerCase();
  if (u === 'k' || u === 'ng' || u === 'ngan' || u === 'ngàn') return 0.001;
  if (u === 'tr' || u === 'm' || u === 'trieu' || u === 'triệu') return 1;
  if (u === 'ty' || u === 'tỷ') return 1000;
  if (u === 'đ' || u === 'd' || u === 'vnd') return 0.000001;
  return 1;
}

function maskRange(chars: string[], start: number, end: number): void {
  for (let i = start; i < end; i += 1) {
    if (chars[i] !== '\n') {
      chars[i] = ' ';
    }
  }
}

function applyMaskPattern(chars: string[], source: string, regex: RegExp, captureGroup = 0): void {
  regex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(source)) !== null) {
    const full = m[0];
    if (captureGroup === 0) {
      maskRange(chars, m.index, m.index + full.length);
    } else {
      const target = m[captureGroup];
      if (!target) continue;
      const offsetInMatch = full.lastIndexOf(target);
      if (offsetInMatch >= 0) {
        const start = m.index + offsetInMatch;
        maskRange(chars, start, start + target.length);
      }
    }
  }
}

function maskNonMoneySpans(text: string): string {
  const chars = text.split('');
  const snapshot0 = chars.join('');
  applyMaskPattern(chars, snapshot0, DATE_RANGE_SLASH_RE);
  applyMaskPattern(chars, snapshot0, DATE_SLASH_RANGE_RE);
  applyMaskPattern(chars, snapshot0, DATE_SLASH_RE);
  applyMaskPattern(chars, snapshot0, DATE_ISO_RE);
  applyMaskPattern(chars, snapshot0, DATE_DMY_HYPHEN_RE);
  applyMaskPattern(chars, snapshot0, TIME_H_RE);
  applyMaskPattern(chars, snapshot0, TIME_COLON_RE);

  const snapshot1 = chars.join('');
  applyMaskPattern(chars, snapshot1, NON_MONEY_COUNTER_AFTER_RE);

  const snapshot2 = chars.join('');
  applyMaskPattern(chars, snapshot2, NON_MONEY_DATE_RANGE_RE, 1);
  applyMaskPattern(chars, snapshot2, NON_MONEY_CONTEXT_BEFORE_RE, 1);

  return chars.join('');
}

function isBoundaryBeforeToken(workingChars: string[], index: number): boolean {
  if (index <= 0) return true;
  const prev = workingChars[index - 1];
  return !/[a-zA-Z0-9đĐà-ỹÀ-Ỹ/.]/.test(prev);
}

function extractClauseLabel(maskedText: string, start: number, end: number, matchRaw: string): string {
  const lineStart = maskedText.lastIndexOf('\n', start - 1) + 1;
  const nextNewline = maskedText.indexOf('\n', end);
  const lineEnd = nextNewline === -1 ? maskedText.length : nextNewline;

  const beforeInLine = maskedText.slice(lineStart, start);
  const clauseOffsetInLine = Math.max(beforeInLine.lastIndexOf('.'), beforeInLine.lastIndexOf(';')) + 1;
  const clauseStart = lineStart + clauseOffsetInLine;

  const afterInLine = maskedText.slice(end, lineEnd);
  const dotIdx = afterInLine.indexOf('.');
  const semiIdx = afterInLine.indexOf(';');
  let afterClauseOffset = afterInLine.length;
  if (dotIdx >= 0) afterClauseOffset = Math.min(afterClauseOffset, dotIdx);
  if (semiIdx >= 0) afterClauseOffset = Math.min(afterClauseOffset, semiIdx);
  const clauseEnd = end + afterClauseOffset;

  const clauseSlice = maskedText.slice(clauseStart, clauseEnd);
  const cleaned = clauseSlice
    .replace(matchRaw, ' ')
    .replace(/[+-]?\s*(?:\d+(?:\.\d+)?|\.\d+)(?:\s*(?:k|ng|ngàn|ngan|tr|triệu|trieu|tỷ|ty|đ|vnd))?/gi, ' ')
    .replace(/[\s:;\-–•·.,()[\]]+/g, ' ')
    .trim();
  if (!cleaned) return 'Khoản mục';
  return cleaned.length > 26 ? `${cleaned.slice(0, 24).trim()}…` : cleaned;
}

/**
 * Phân tích thông minh các khoản tiền (triệu, tr, 5tr215330, k, đ, số thập phân/âm)
 * trong ghi chú tiếng Việt, tự động bỏ qua ngày/giờ/số đếm/lịch nhắc.
 */
export function analyzeNoteMoney(rawText: string): NoteMoneyAnalysis {
  if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
    return {
      items: [],
      includedCount: 0,
      hasMixedSigns: false,
      hasNegativeOnly: false,
      netMillion: 0,
      exactNetMillion: 0,
      positiveMillion: 0,
      expenseAbsMillion: 0,
      shouldSuggest: false,
      shouldSuggestInlineExpense: false,
    };
  }

  const masked = maskNonMoneySpans(rawText);
  const working = masked.split('');
  const found: {
    start: number;
    end: number;
    raw: string;
    amountMillion: number;
    isCompoundOrVnd: boolean;
    hasUnit: boolean;
  }[] = [];

  const claimMatches = (
    regex: RegExp,
    parseFn: (m: RegExpExecArray) => { amountMillion: number; isCompoundOrVnd: boolean; hasUnit: boolean } | null
  ) => {
    const src = working.join('');
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(src)) !== null) {
      if (!isBoundaryBeforeToken(working, m.index)) continue;

      const parsed = parseFn(m);
      if (!parsed || !Number.isFinite(parsed.amountMillion)) continue;

      const start = m.index;
      const end = m.index + m[0].length;
      found.push({
        start,
        end,
        raw: rawText.slice(start, end).trim(),
        amountMillion: roundSix(parsed.amountMillion),
        isCompoundOrVnd: parsed.isCompoundOrVnd,
        hasUnit: parsed.hasUnit,
      });
      maskRange(working, start, end);
    }
  };

  // 1. Compound Vietnamese money e.g. 5tr215330, 2tr5, 1tr050, 2tr500k, 1ty2
  claimMatches(COMPOUND_UNIT_RE, (m) => {
    const sign = m[1] === '-' ? -1 : 1;
    const major = Number(m[2]);
    const majorUnit = m[3].toLowerCase();
    const minorDigits = m[4];
    const minorSuffix = m[5]?.toLowerCase();
    if (!Number.isFinite(major)) return null;

    const isBillion = majorUnit === 'tỷ' || majorUnit === 'ty';
    let minorInMajor: number;
    if (minorSuffix && !isBillion) {
      // e.g. 1tr50k => 1 + 50 * 0.001 = 1.05 triệu
      minorInMajor = Number(minorDigits) * 0.001;
    } else {
      minorInMajor = Number(minorDigits) / 10 ** minorDigits.length;
    }
    const baseMillion = isBillion ? (major + minorInMajor) * 1000 : major + minorInMajor;
    return {
      amountMillion: sign * baseMillion,
      isCompoundOrVnd: true,
      hasUnit: true,
    };
  });

  // 2. Quantity * unit price e.g. 2 x 150k, 3 * 0.25
  claimMatches(MULTIPLIER_EXPR_RE, (m) => {
    const sign = m[1] === '-' ? -1 : 1;
    const qtyStr = m[2];
    const priceStr = m[3];
    const unit = m[4];
    // Skip bare "3 x 4" unless decimal or money unit is present
    if (!unit && !qtyStr.includes('.') && !priceStr.includes('.')) return null;
    const qty = Number(qtyStr);
    const price = Number(priceStr);
    if (!Number.isFinite(qty) || !Number.isFinite(price)) return null;
    const factor = unit ? unitScaleToMillion(unit) : 1;
    return {
      amountMillion: sign * qty * price * factor,
      isCompoundOrVnd: Boolean(unit),
      hasUnit: Boolean(unit),
    };
  });

  // 3. Dot-grouped VND with unit (250.000đ) or comma-grouped VND (250,000 / 1,250,000 VND)
  claimMatches(VND_GROUPED_RE, (m) => {
    const sign = m[1] === '-' ? -1 : 1;
    const rawGrouped = m[2] || m[4];
    if (!rawGrouped) return null;
    const vnd = Number(rawGrouped.replace(/[.,]/g, ''));
    if (!Number.isFinite(vnd) || vnd <= 0) return null;
    return {
      amountMillion: sign * vnd * 0.000001,
      isCompoundOrVnd: true,
      hasUnit: true,
    };
  });

  // 4. Standard number + unit e.g. 1.33 tr, 800k, 1tr, 2 triệu
  claimMatches(STANDARD_UNIT_RE, (m) => {
    const sign = m[1] === '-' ? -1 : 1;
    const num = Number(m[2]);
    const unit = m[3] || m[4];
    if (!Number.isFinite(num) || !unit) return null;
    const uLower = unit.toLowerCase();
    const isShorthand =
      uLower === 'k' ||
      uLower === 'ng' ||
      uLower === 'ngàn' ||
      uLower === 'ngan' ||
      uLower === 'đ' ||
      uLower === 'd' ||
      uLower === 'vnd' ||
      uLower === 'tr' ||
      uLower === 'm';
    return {
      amountMillion: sign * num * unitScaleToMillion(unit),
      isCompoundOrVnd: isShorthand,
      hasUnit: true,
    };
  });

  // 5. Bare decimal (0.271, 1.64, -0.05) or explicit signed integer (-2, +5)
  claimMatches(BARE_MONEY_RE, (m) => {
    const sign = m[1] === '-' ? -1 : 1;
    const hasExplicitSign = Boolean(m[1]);
    const numStr = m[2];
    const hasDecimal = numStr.includes('.');
    if (!hasDecimal && !hasExplicitSign) return null;
    const num = Number(numStr);
    if (!Number.isFinite(num)) return null;
    return {
      amountMillion: sign * num,
      isCompoundOrVnd: false,
      hasUnit: false,
    };
  });

  found.sort((a, b) => a.start - b.start);

  const items: ParsedNoteMoneyItem[] = [];
  for (let idx = 0; idx < found.length; idx += 1) {
    const entry = found[idx];
    const lineStart = rawText.lastIndexOf('\n', entry.start - 1) + 1;

    // Inspect sentence prefix on same line so "(trong đó: A 0.085, B 0.186)" marks every item inside as sub-breakdown
    const beforeInLine = rawText.slice(lineStart, entry.start);
    let lastSentenceSep = -1;
    for (let c = 0; c < beforeInLine.length; c += 1) {
      const ch = beforeInLine[c];
      const nextCh = beforeInLine[c + 1] ?? '';
      if (ch === ';' || (ch === '.' && (nextCh === '' || /\s/.test(nextCh)))) {
        lastSentenceSep = c;
      }
    }
    const sentencePrefix = lastSentenceSep >= 0 ? beforeInLine.slice(lastSentenceSep + 1) : beforeInLine;

    const isSubBreakdown = items.length > 0 && SUB_BREAKDOWN_PREFIX_RE.test(sentencePrefix);

    items.push({
      id: `item_${idx}_${entry.start}`,
      raw: entry.raw,
      amountMillion: entry.amountMillion,
      absMillion: roundSix(Math.abs(entry.amountMillion)),
      lineLabel: extractClauseLabel(masked, entry.start, entry.end, entry.raw),
      isSubBreakdown,
      includedByDefault: !isSubBreakdown,
      isCompoundOrVnd: entry.isCompoundOrVnd,
    });
  }

  return summarizeNoteMoneyItems(items);
}

/**
 * Tổng hợp từ danh sách item đã chọn/bỏ chọn để tính tổng ròng, tổng thu, và tổng chi âm.
 */
export function summarizeNoteMoneyItems(
  items: ParsedNoteMoneyItem[],
  excludedIds?: Set<string>
): NoteMoneyAnalysis {
  let rawNet = 0;
  let rawPositive = 0;
  let rawExpenseAbs = 0;
  let includedCount = 0;
  let hasCompoundOrVnd = false;

  for (const item of items) {
    if (item.isCompoundOrVnd) hasCompoundOrVnd = true;
    const isIncluded = excludedIds ? !excludedIds.has(item.id) : item.includedByDefault;
    if (!isIncluded) continue;
    includedCount += 1;
    rawNet += item.amountMillion;
    if (item.amountMillion > 0) {
      rawPositive += item.amountMillion;
    } else if (item.amountMillion < 0) {
      rawExpenseAbs += Math.abs(item.amountMillion);
    }
  }

  const exactNetMillion = roundSix(rawNet);
  const netMillion = roundMillion(exactNetMillion);
  const positiveMillion = roundMillion(roundSix(rawPositive));
  const expenseAbsMillion = roundMillion(roundSix(rawExpenseAbs));
  const hasMixedSigns = rawPositive > 0 && rawExpenseAbs > 0;
  const hasNegativeOnly = rawPositive === 0 && rawExpenseAbs > 0;

  return {
    items,
    includedCount,
    hasMixedSigns,
    hasNegativeOnly,
    netMillion,
    exactNetMillion,
    positiveMillion,
    expenseAbsMillion,
    shouldSuggest: items.length >= 2 || hasMixedSigns || hasNegativeOnly || hasCompoundOrVnd,
    shouldSuggestInlineExpense: items.length >= 1,
  };
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Định dạng hiển thị ngày + giờ rõ ràng trên tiêu đề từng tờ ghi chú (VD: "11:25 · Hôm nay", "00:50 · 18/12").
 */
export function formatNoteDateTime(ts?: number, nowTs = Date.now()): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return 'Vừa xong';
  const d = new Date(ts);
  const now = new Date(nowTs);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

  const isSameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (isSameDay) {
    return `${hhmm} · Hôm nay`;
  }

  const datePart =
    d.getFullYear() === now.getFullYear()
      ? `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`
      : `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
  return `${hhmm} · ${datePart}`;
}

/**
 * Định dạng ngày giờ đầy đủ cho tooltip (luôn có HH:mm · dd/MM/yyyy).
 */
export function formatFullNoteTimestamp(ts?: number): string {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return '';
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} · ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/**
 * Chuỗi ngày giờ nhanh để chèn vào nội dung note khi ghi chép chi tiêu.
 */
export function formatTimestampInsertText(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()}`;
}
