import type { BudgetRatioScheduleItem, BudgetTreeNode } from '../types/budget';

/**
 * Tiện ích quy đổi giữa "số tiền tuyệt đối (triệu VND)" và "% tỷ lệ (report)" cho màn hình Phân bổ ngân sách & nhập liệu.
 *
 * Khi `allocationMode === 'amount'` (hoặc node có `fixedAmount`), `fixedAmount` (triệu VND) là nguồn sự thật cố định qua các tháng;
 * `ratioPercent` chỉ mang tính chất báo cáo (report) và được tính động theo gốc thu nhập / ngân sách quan sát.
 */

export type MoneyInputUnit = 'million' | 'thousand';

/** Kiểm tra node có mang số tiền tuyệt đối hợp lệ không. */
export const hasFixedAmount = (node?: Partial<BudgetTreeNode> | null): boolean =>
  typeof node?.fixedAmount === 'number' && Number.isFinite(node.fixedAmount);

/** Kiểm tra một cây ngân sách có bất kỳ node nào đã lưu số tiền tuyệt đối chưa. */
export const treeHasFixedAmounts = (groups?: BudgetTreeNode[]): boolean => {
  if (!Array.isArray(groups)) return false;
  return groups.some(
    (g) => hasFixedAmount(g) || (Array.isArray(g.children) && g.children.some((c) => hasFixedAmount(c)))
  );
};

/** Kiểm tra một mốc ngân sách có đang chạy theo cơ chế Số tiền tuyệt đối hay không. */
export const isAmountModeSchedule = (item?: Partial<BudgetRatioScheduleItem> | null): boolean => {
  if (!item) return false;
  if (item.allocationMode === 'amount') return true;
  if (item.allocationMode === 'percent') return false;
  return treeHasFixedAmounts(item.rootGroups);
};

/** Quy đổi % report (cho hiển thị không giới hạn cứng ở 100%). */
export const computeReportPercent = (amount: number, reportDenominator: number): number => {
  if (!Number.isFinite(amount) || !Number.isFinite(reportDenominator) || reportDenominator <= 0) return 0;
  return Math.max(0, (amount / reportDenominator) * 100);
};

/**
 * Lấy số tiền tuyệt đối của một node (không kiểm tra isActive để vẫn hiển thị giá trị đã nhập khi tạm tắt).
 * - Nếu là node có fixedAmount: trả về trực tiếp fixedAmount.
 * - Nếu là nhóm cha chưa có fixedAmount trực tiếp nhưng có con: tổng active children (nếu con có fixedAmount).
 * - Fallback legacy: quy đổi từ `ratioPercent` trên `fallbackBase`.
 */
export const resolveDisplayNodeAmount = (node: BudgetTreeNode, fallbackBase = 0): number => {
  if (hasFixedAmount(node)) {
    return Math.max(0, roundMillion(node.fixedAmount as number));
  }
  if (Array.isArray(node.children) && node.children.length > 0 && node.children.some((c) => hasFixedAmount(c))) {
    const sum = node.children
      .filter((c) => c.isActive)
      .reduce((acc, c) => acc + resolveDisplayNodeAmount(c, fallbackBase), 0);
    return roundMillion(sum);
  }
  return roundMillion(percentToAmount(node.ratioPercent ?? 0, fallbackBase));
};

/** Lấy số tiền hiệu lực của một node đang bật (trả về 0 nếu isActive === false). */
export const resolveActiveNodeAmount = (node: BudgetTreeNode, fallbackBase = 0): number => {
  if (!node.isActive) return 0;
  if (Array.isArray(node.children) && node.children.length > 0) {
    const activeChildren = node.children.filter((c) => c.isActive);
    if (activeChildren.length > 0) {
      if (hasFixedAmount(node) || activeChildren.some((c) => hasFixedAmount(c))) {
        const sum = activeChildren.reduce((acc, c) => acc + resolveActiveNodeAmount(c, fallbackBase), 0);
        return roundMillion(sum);
      }
    }
  }
  if (hasFixedAmount(node)) {
    return Math.max(0, roundMillion(node.fixedAmount as number));
  }
  return roundMillion(percentToAmount(node.ratioPercent ?? 0, fallbackBase));
};

/** Tổng số tiền đã phân bổ qua các nhóm chính đang bật. */
export const sumActiveGroupsAmount = (groups: BudgetTreeNode[], fallbackBase = 0): number => {
  if (!Array.isArray(groups)) return 0;
  return roundMillion(
    groups.filter((g) => g.isActive).reduce((sum, g) => sum + resolveActiveNodeAmount(g, fallbackBase), 0)
  );
};

/**
 * Chuyển đổi cây ngân sách (kể cả legacy `%`) sang cây Số tiền tuyệt đối (`fixedAmount`),
 * neo theo `anchorBase` (mặc định giữ nguyên tổng nhóm và danh mục con chính xác tới 3 số lẻ triệu).
 */
export const convertTreeToAmountMode = (groups: BudgetTreeNode[], anchorBase: number): BudgetTreeNode[] => {
  const safeBase = isValidBase(anchorBase) ? anchorBase : 0;
  const cloned = JSON.parse(JSON.stringify(groups || [])) as BudgetTreeNode[];

  const convertNode = (node: BudgetTreeNode): BudgetTreeNode => {
    if (Array.isArray(node.children) && node.children.length > 0) {
      const convertedChildren = node.children.map(convertNode);
      const activeChildren = convertedChildren.filter((c) => c.isActive);
      const childrenAmountSum =
        activeChildren.length > 0
          ? roundMillion(activeChildren.reduce((s, c) => s + (c.fixedAmount ?? 0), 0))
          : hasFixedAmount(node)
            ? roundMillion(Math.max(0, node.fixedAmount as number))
            : roundMillion(percentToAmount(node.ratioPercent ?? 0, safeBase));
      return {
        ...node,
        fixedAmount: childrenAmountSum,
        children: convertedChildren,
      };
    }

    const leafAmt = hasFixedAmount(node)
      ? roundMillion(Math.max(0, node.fixedAmount as number))
      : roundMillion(percentToAmount(node.ratioPercent ?? 0, safeBase));

    return {
      ...node,
      fixedAmount: leafAmt,
    };
  };

  return cloned.map(convertNode);
};

/**
 * Cập nhật lại trường `ratioPercent` trên cây chỉ để phục vụ report/chart tương thích ngược,
 * tuyệt đối KHÔNG làm thay đổi `fixedAmount`.
 */
export const syncTreeReportRatios = (groups: BudgetTreeNode[], reportBase: number): BudgetTreeNode[] => {
  const totalFixed = sumActiveGroupsAmount(groups, reportBase);
  const denom = isValidBase(reportBase) ? reportBase : totalFixed;

  const syncNode = (node: BudgetTreeNode): BudgetTreeNode => {
    const amt = resolveDisplayNodeAmount(node, denom);
    const pct = denom > 0 ? computeReportPercent(amt, denom) : 0;
    return {
      ...node,
      fixedAmount: amt,
      ratioPercent: Math.round(pct * 10000) / 10000,
      children: Array.isArray(node.children) ? node.children.map(syncNode) : node.children,
    };
  };

  return (groups || []).map(syncNode);
};

/** Làm tròn 2 chữ số thập phân (0,01% ~ 0,008 triệu ở gốc 80 triệu). */
export const roundRatio = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
};

/** Gốc hợp lệ để quy đổi (> 0 và hữu hạn). */
export const isValidBase = (base: number | undefined | null): base is number =>
  typeof base === 'number' && Number.isFinite(base) && base > 0;

/** % → số tiền (triệu). Gốc không hợp lệ trả về 0. */
export const percentToAmount = (percent: number, base: number): number => {
  if (!isValidBase(base) || !Number.isFinite(percent)) return 0;
  return (base * percent) / 100;
};

/**
 * Số tiền (triệu) → % (giữ độ chính xác cao, kẹp trong 0..100).
 * Không làm tròn 2 chữ số % ở đây để tránh làm lệch/làm tròn ngược số tiền người dùng đã nhập
 * (vd: với gốc 489.82 triệu, 0.01% đã lệch ~0.05 triệu). Gốc không hợp lệ trả về 0.
 */
export const amountToPercent = (amount: number, base: number): number => {
  if (!isValidBase(base) || !Number.isFinite(amount)) return 0;
  const pct = (amount / base) * 100;
  return Math.max(0, Math.min(100, pct));
};

/** Làm tròn số tiền hiển thị/nhập tới `decimals` chữ số thập phân (mặc định 2). */
export const roundAmount = (amount: number, decimals = 2): number => {
  if (!Number.isFinite(amount)) return 0;
  const factor = 10 ** decimals;
  return Math.round(amount * factor) / factor;
};

/** Làm tròn số tiền triệu VND tới 3 chữ số thập phân (chính xác tới 1 ngàn đồng). */
export const roundMillion = (amount: number): number => roundAmount(amount, 3);

/** Quy đổi ngàn đồng → triệu VND (1,000 ngàn = 1 triệu). */
export const thousandToMillion = (thousand: number): number => {
  if (!Number.isFinite(thousand)) return 0;
  return thousand / 1000;
};

/** Quy đổi triệu VND → ngàn đồng (làm tròn tới 1 ngàn đồng, tránh sai số dấu phẩy động). */
export const millionToThousand = (million: number): number => {
  if (!Number.isFinite(million)) return 0;
  return Math.round(million * 1000);
};

/**
 * Lọc chuỗi đang gõ cho ô số thập phân (chấp nhận cả dấu '.' của bàn phím Tiếng Anh
 * lẫn dấu ',' của bàn phím Tiếng Việt trên iOS/Android, tối đa 1 dấu ngăn cách thập phân).
 */
export const sanitizeDecimalDraft = (raw: string, allowNegative = false): string => {
  if (!raw) return '';
  let result = '';
  let hasSeparator = false;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if ((ch === '.' || ch === ',') && !hasSeparator) {
      hasSeparator = true;
      result += ch;
    } else if (allowNegative && ch === '-' && result === '') {
      result += ch;
    }
  }
  return result;
};

/**
 * Lọc chuỗi đang gõ cho ô số nguyên (chỉ giữ chữ số, tùy chọn dấu '-' ở đầu).
 */
export const sanitizeIntegerDraft = (raw: string, allowNegative = false): string => {
  if (!raw) return '';
  let result = '';
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if (allowNegative && ch === '-' && result === '') {
      result += ch;
    }
  }
  return result;
};

/**
 * Chuyển draft đang gõ thành chuỗi số hợp lệ cho Number(...), tránh NaN khi người dùng mới gõ '.' hoặc ','.
 */
export const normalizeDecimalDraftForCaller = (raw: string): string => {
  if (raw === '') return '';
  const dotRaw = raw.replace(/,/g, '.');
  if (dotRaw === '.' || dotRaw === '-' || dotRaw === '-.') return '0';
  return dotRaw;
};

/**
 * Chuẩn hóa chuỗi số thập phân (hỗ trợ cả '.' trên iOS Tiếng Anh lẫn ',' trên iOS Tiếng Việt).
 */
export const parseDecimalInput = (raw: string, allowNegative = false): number => {
  const normalized = normalizeDecimalDraftForCaller(raw.trim());
  if (normalized === '') return 0;
  const val = Number(normalized);
  if (!Number.isFinite(val)) return 0;
  return allowNegative ? val : Math.max(0, val);
};

/** Chuẩn hóa chuỗi số thập phân (hỗ trợ cả dấu ',' trên bàn phím tiếng Việt) thành số >= 0. */
export const parseNonNegativeDecimal = (raw: string): number => parseDecimalInput(raw, false);
