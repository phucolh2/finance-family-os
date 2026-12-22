import { roundMillion } from './budgetAmount';

export type CalcInputUnit = 'million' | 'thousand' | 'vnd';

export interface CalcEvaluationResult {
  ok: boolean;
  millionValue: number;
  numericCopyText: string;
  twoDecimalCopyText: string;
  vndValue: number;
  error?: string;
}

interface DimensionalValue {
  val: number;
  hasUnit: boolean;
  isPercent?: boolean;
}

type Token =
  | { type: 'num'; val: number; hasUnit: boolean; isPercent: boolean }
  | { type: 'op'; op: '+' | '-' | '*' | '/' }
  | { type: 'paren'; paren: '(' | ')' };

export function scaleFactorToMillion(unit: CalcInputUnit): number {
  if (unit === 'thousand') return 0.001;
  if (unit === 'vnd') return 0.000001;
  return 1;
}

function suffixFactorToMillion(suffix: string): number | null {
  const s = suffix.toLowerCase();
  if (s === 'k' || s === 'ng' || s === 'ngan' || s === 'ngàn') return 0.001;
  if (s === 'tr' || s === 'm' || s === 'trieu' || s === 'triệu') return 1;
  if (s === 'ty' || s === 'tỷ' || s === 'b') return 1000;
  if (s === 'd' || s === 'đ' || s === 'vnd') return 0.000001;
  return null;
}

function normalizeCommaSeparators(rawExpr: string, unit: CalcInputUnit): string {
  // Collapse explicit multi-group thousands formatting like "1,500,000"
  let out = rawExpr.replace(/\b\d{1,3}(?:,\d{3}){2,}\b/g, (match) => match.replace(/,/g, ''));
  // In VND mode, single ",000" (e.g. "450,000") represents thousands separator
  if (unit === 'vnd') {
    out = out.replace(/\b(\d{1,3}),(\d{3})\b/g, '$1$2');
  }
  // Treat remaining commas (e.g. "0,5", "1,25", "0,055" from Vietnamese iOS keyboard) as decimal point
  return out.replace(/,/g, '.');
}

function tokenizeCalcExpression(rawExpr: string, unit: CalcInputUnit): Token[] {
  const normalized = normalizeCommaSeparators(
    rawExpr
      .trim()
      .replace(/[×✕]/g, '*')
      .replace(/[÷]/g, '/'),
    unit
  );

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', op: ch });
      i += 1;
      continue;
    }

    if (ch === 'x' || ch === 'X') {
      // Treat standalone 'x' between expressions/numbers as multiplication
      tokens.push({ type: 'op', op: '*' });
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', paren: ch });
      i += 1;
      continue;
    }

    if (/\d|\./.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < normalized.length && (/\d/.test(normalized[i]) || normalized[i] === '.')) {
        if (normalized[i] === '.') {
          dotCount += 1;
          if (dotCount > 1) {
            throw new Error('Số thập phân không hợp lệ');
          }
        }
        numStr += normalized[i];
        i += 1;
      }
      const rawNum = Number(numStr);
      if (!Number.isFinite(rawNum)) {
        throw new Error('Số không hợp lệ');
      }

      // Check optional % or Vietnamese currency unit suffix right after the number
      if (i < normalized.length && normalized[i] === '%') {
        tokens.push({ type: 'num', val: rawNum / 100, hasUnit: false, isPercent: true });
        i += 1;
        continue;
      }

      let suffix = '';
      while (i < normalized.length && /[a-zA-ZđĐàáảãạăằắẳẵặâầấẩẫậêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/.test(normalized[i])) {
        suffix += normalized[i];
        i += 1;
      }

      if (suffix) {
        const factor = suffixFactorToMillion(suffix);
        if (factor === null) {
          throw new Error(`Đơn vị "${suffix}" không được hỗ trợ`);
        }
        tokens.push({
          type: 'num',
          val: rawNum * factor,
          hasUnit: true,
          isPercent: false,
        });
      } else {
        tokens.push({
          type: 'num',
          val: rawNum,
          hasUnit: false,
          isPercent: false,
        });
      }
      continue;
    }

    throw new Error(`Ký tự "${ch}" không hợp lệ`);
  }

  return tokens;
}

/**
 * Safe recursive-descent arithmetic evaluator tailored for Finance Family OS.
 * Supports k (ngàn), tr (triệu), ty (tỷ), đ/vnd, %, parentheses, and implicit bare unit scaling.
 */
const MAX_CALC_EXPR_LENGTH = 400;
const MAX_CALC_PAREN_DEPTH = 32;

export function evaluateCalcExpression(
  rawExpr: string,
  inputUnit: CalcInputUnit = 'million'
): CalcEvaluationResult {
  if (!rawExpr.trim()) {
    return {
      ok: false,
      millionValue: 0,
      numericCopyText: '0',
      twoDecimalCopyText: '0',
      vndValue: 0,
      error: 'Nhập phép tính để bắt đầu',
    };
  }

  if (rawExpr.length > MAX_CALC_EXPR_LENGTH) {
    return {
      ok: false,
      millionValue: 0,
      numericCopyText: '0',
      twoDecimalCopyText: '0',
      vndValue: 0,
      error: `Biểu thức quá dài (tối đa ${MAX_CALC_EXPR_LENGTH} ký tự)`,
    };
  }

  try {
    const tokens = tokenizeCalcExpression(rawExpr, inputUnit);
    if (tokens.length === 0) {
      return {
        ok: false,
        millionValue: 0,
        numericCopyText: '0',
        twoDecimalCopyText: '0',
        vndValue: 0,
        error: 'Nhập phép tính để bắt đầu',
      };
    }

    const scale = scaleFactorToMillion(inputUnit);
    let pos = 0;
    let parenDepth = 0;

    const toMillion = (d: DimensionalValue): number =>
      d.hasUnit || d.isPercent ? d.val : d.val * scale;

    const parsePrimary = (): DimensionalValue => {
      const tok = tokens[pos];
      if (!tok) throw new Error('Biểu thức chưa hoàn chỉnh');

      if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
        pos += 1;
        if (parenDepth + 1 > MAX_CALC_PAREN_DEPTH) {
          throw new Error('Biểu thức lồng quá sâu');
        }
        parenDepth += 1;
        try {
          const inner = parsePrimary();
          return {
            val: tok.op === '-' ? -inner.val : inner.val,
            hasUnit: inner.hasUnit,
            isPercent: inner.isPercent,
          };
        } finally {
          parenDepth -= 1;
        }
      }

      if (tok.type === 'paren' && tok.paren === '(') {
        pos += 1;
        if (parenDepth + 1 > MAX_CALC_PAREN_DEPTH) {
          throw new Error('Biểu thức lồng ngoặc quá sâu');
        }
        parenDepth += 1;
        try {
          const inner = parseExpr();
          const closeTok = tokens[pos];
          if (closeTok?.type !== 'paren' || closeTok.paren !== ')') {
            throw new Error('Thiếu dấu ngoặc đóng ")"');
          }
          pos += 1;
          return inner;
        } finally {
          parenDepth -= 1;
        }
      }

      if (tok.type === 'num') {
        pos += 1;
        return { val: tok.val, hasUnit: tok.hasUnit, isPercent: tok.isPercent };
      }

      throw new Error('Cú pháp phép tính không hợp lệ');
    };

    const parseTerm = (): DimensionalValue => {
      let left = parsePrimary();
      while (pos < tokens.length) {
        const tok = tokens[pos];
        if (tok.type === 'op' && (tok.op === '*' || tok.op === '/')) {
          pos += 1;
          const right = parsePrimary();
          if (tok.op === '*') {
            if (left.hasUnit && !right.hasUnit) {
              left = { val: left.val * right.val, hasUnit: true };
            } else if (!left.hasUnit && right.hasUnit) {
              left = { val: left.val * right.val, hasUnit: true };
            } else {
              left = { val: left.val * right.val, hasUnit: left.hasUnit || right.hasUnit };
            }
          } else {
            if (right.val === 0) throw new Error('Không thể chia cho 0');
            left = { val: left.val / right.val, hasUnit: left.hasUnit };
          }
        } else {
          break;
        }
      }
      return left;
    };

    const parseExpr = (): DimensionalValue => {
      let left = parseTerm();
      while (pos < tokens.length) {
        const tok = tokens[pos];
        if (tok.type === 'op' && (tok.op === '+' || tok.op === '-')) {
          pos += 1;
          const right = parseTerm();
          const sign = tok.op === '+' ? 1 : -1;
          if (right.isPercent) {
            left = {
              val: left.val + sign * (left.val * right.val),
              hasUnit: left.hasUnit,
            };
          } else if (left.hasUnit === right.hasUnit) {
            left = {
              val: left.val + sign * right.val,
              hasUnit: left.hasUnit,
            };
          } else {
            left = {
              val: toMillion(left) + sign * toMillion(right),
              hasUnit: true,
            };
          }
        } else {
          break;
        }
      }
      return left;
    };

    const rawResult = parseExpr();
    if (pos < tokens.length) {
      throw new Error('Biểu thức dư ký tự không hợp lệ');
    }

    const millionValRaw = rawResult.hasUnit || rawResult.isPercent
      ? rawResult.val
      : rawResult.val * scale;

    if (!Number.isFinite(millionValRaw)) {
      throw new Error('Kết quả vượt giới hạn số');
    }

    const rounded3 = roundMillion(millionValRaw);
    const rounded2 = Math.round(millionValRaw * 100) / 100;

    return {
      ok: true,
      millionValue: rounded3,
      numericCopyText: String(rounded3),
      twoDecimalCopyText: String(rounded2),
      vndValue: Math.round(rounded3 * 1_000_000),
    };
  } catch (err) {
    return {
      ok: false,
      millionValue: 0,
      numericCopyText: '0',
      twoDecimalCopyText: '0',
      vndValue: 0,
      error: (err as Error)?.message || 'Phép tính chưa hợp lệ',
    };
  }
}
