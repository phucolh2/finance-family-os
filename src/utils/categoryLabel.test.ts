import { describe, it, expect } from 'vitest';
import { resolveBudgetCategoryInfo } from './categoryLabel';
import type { BudgetRatioScheduleItem } from '../types/budget';

describe('resolveBudgetCategoryInfo', () => {
  const mockSchedule = [
    {
      id: 'sched-1',
      effectiveMonth: 11,
      effectiveYear: 2026,
      ratios: [],
      rootGroups: [
        {
          id: 'group_1794676800000_abc',
          groupId: 'housing_basic',
          name: 'Chi tiêu cần thiết',
          classification: 'expense',
          ratioPercent: 50,
          isActive: true,
          children: [
            {
              id: 'item_1794676890432_gwm3laxhu',
              name: 'Thuê nhà/Mua nhà cơ bản',
              ratioPercent: 25,
              isActive: true,
            },
            {
              id: 'item_1794677034864_o6o7xtxho',
              name: 'Ăn uống cơ bản',
              ratioPercent: 25,
              isActive: true,
            },
          ],
        },
      ],
    },
  ] as unknown as BudgetRatioScheduleItem[];

  it('resolves raw item_... IDs to human-readable Vietnamese leaf and group names', () => {
    const res = resolveBudgetCategoryInfo('item_1794676890432_gwm3laxhu', mockSchedule, 12, 2026);
    expect(res.name).toBe('Thuê nhà/Mua nhà cơ bản');
    expect(res.groupName).toBe('Chi tiêu cần thiết');
    expect(res.fullLabel).toBe('Chi tiêu cần thiết / Thuê nhà/Mua nhà cơ bản');
  });

  it('resolves slash-separated groupId/itemId keys', () => {
    const res = resolveBudgetCategoryInfo('housing_basic/item_1794677034864_o6o7xtxho', mockSchedule, 12, 2026);
    expect(res.name).toBe('Ăn uống cơ bản');
    expect(res.groupName).toBe('Chi tiêu cần thiết');
    expect(res.fullLabel).toBe('Chi tiêu cần thiết / Ăn uống cơ bản');
  });

  it('never leaks raw orphaned item_... hash IDs into UI', () => {
    const res = resolveBudgetCategoryInfo('item_9999999999_orphan', mockSchedule, 12, 2026);
    expect(res.name).toBe('Hạng mục chi tiêu khác');
  });

  it('preserves already human-readable category names', () => {
    const res = resolveBudgetCategoryInfo('Nhà cửa & Sinh hoạt', mockSchedule, 12, 2026);
    expect(res.name).toBe('Nhà cửa & Sinh hoạt');
  });
});
