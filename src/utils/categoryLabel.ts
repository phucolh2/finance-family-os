import type { BudgetRatioScheduleItem, BudgetTreeNode } from '../types/budget';

export interface ResolvedCategoryInfo {
  name: string;
  groupName?: string;
  fullLabel: string;
}

const SPECIAL_CATEGORY_LABELS: Record<string, string> = {
  living_daily: 'Sinh hoạt hàng ngày',
  housing_basic: 'Nhà cửa & sinh hoạt',
  'housing-basic': 'Nhà cửa & sinh hoạt cơ bản',
  future_investing: 'Tương lai & đầu tư',
  'future-investing': 'Tương lai & đầu tư',
  safety_reserve: 'Bình an & dự phòng',
  'safety-reserve': 'Bình an & dự phòng',
  family_experience: 'Yêu thương & sự kiện',
  'family-experience': 'Yêu thương & sự kiện',
  health_growth: 'Sức khỏe & phát triển',
  'health-growth': 'Sức khỏe & phát triển',
};

function indexTreeNodes(
  nodes: BudgetTreeNode[] | undefined,
  map: Map<string, { name: string; groupName?: string }>,
  rootGroupName?: string
) {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    const currentGroupName = rootGroupName || node.name;
    const info = {
      name: node.name,
      groupName: rootGroupName && rootGroupName !== node.name ? rootGroupName : undefined,
    };
    if (node.id && !map.has(node.id)) {
      map.set(node.id, info);
    }
    if (node.groupId && !map.has(node.groupId)) {
      map.set(node.groupId, { name: node.name });
    }
    if (node.children && node.children.length > 0) {
      indexTreeNodes(node.children, map, currentGroupName);
    }
  }
}

export function buildBudgetCategoryLookup(
  budgetSchedule: BudgetRatioScheduleItem[] = [],
  targetMonth?: number,
  targetYear?: number
): Map<string, { name: string; groupName?: string }> {
  const map = new Map<string, { name: string; groupName?: string }>();
  if (!Array.isArray(budgetSchedule) || budgetSchedule.length === 0) return map;

  const sortedDesc = [...budgetSchedule].sort(
    (a, b) => b.effectiveYear * 12 + b.effectiveMonth - (a.effectiveYear * 12 + a.effectiveMonth)
  );

  // 1. Prioritize the schedule active at (targetMonth, targetYear) if provided
  if (targetMonth && targetYear) {
    const targetVal = targetYear * 12 + targetMonth;
    const activeAtPeriod = sortedDesc.find(
      (s) => s.effectiveYear * 12 + s.effectiveMonth <= targetVal
    );
    if (activeAtPeriod) {
      indexTreeNodes(activeAtPeriod.rootGroups, map);
      (activeAtPeriod.ratios || []).forEach((r) => {
        if (r.categoryId && !map.has(r.categoryId)) {
          map.set(r.categoryId, { name: r.categoryName || SPECIAL_CATEGORY_LABELS[r.group] || r.group });
        }
      });
    }
  }

  // 2. Index all schedules (newest -> oldest) so historical or moved categories still resolve
  for (const sched of sortedDesc) {
    indexTreeNodes(sched.rootGroups, map);
    (sched.ratios || []).forEach((r) => {
      if (r.categoryId && !map.has(r.categoryId)) {
        map.set(r.categoryId, { name: r.categoryName || SPECIAL_CATEGORY_LABELS[r.group] || r.group });
      }
    });
  }

  return map;
}

export function resolveBudgetCategoryInfo(
  rawKey: string,
  budgetSchedule: BudgetRatioScheduleItem[] = [],
  targetMonth?: number,
  targetYear?: number,
  precomputedLookup?: Map<string, { name: string; groupName?: string }>
): ResolvedCategoryInfo {
  if (!rawKey) {
    return { name: 'Không xác định', fullLabel: 'Không xác định' };
  }

  const lookup = precomputedLookup || buildBudgetCategoryLookup(budgetSchedule, targetMonth, targetYear);

  // Direct match
  const direct = lookup.get(rawKey);
  if (direct) {
    return {
      name: direct.name,
      groupName: direct.groupName,
      fullLabel: direct.groupName ? `${direct.groupName} / ${direct.name}` : direct.name,
    };
  }

  // Slash-separated format: "groupId/itemId"
  if (rawKey.includes('/')) {
    const [groupPart, itemPart] = rawKey.split('/');
    const groupHit = lookup.get(groupPart);
    const itemHit = lookup.get(itemPart);
    const groupName = groupHit?.name || SPECIAL_CATEGORY_LABELS[groupPart];
    const itemName =
      itemHit?.name ||
      SPECIAL_CATEGORY_LABELS[itemPart] ||
      (itemPart.startsWith('item_') || itemPart.startsWith('group_') ? 'Khoản mục chi tiêu' : itemPart);

    return {
      name: itemName,
      groupName,
      fullLabel: groupName && groupName !== itemName ? `${groupName} / ${itemName}` : itemName,
    };
  }

  // Known special keys
  if (SPECIAL_CATEGORY_LABELS[rawKey]) {
    const label = SPECIAL_CATEGORY_LABELS[rawKey];
    return { name: label, fullLabel: label };
  }

  // Fallback for orphaned generated IDs so raw hashes never leak into UI
  if (/^(item|group|cat|node)_\d+/i.test(rawKey)) {
    return { name: 'Hạng mục chi tiêu khác', fullLabel: 'Hạng mục chi tiêu khác' };
  }

  return { name: rawKey, fullLabel: rawKey };
}
