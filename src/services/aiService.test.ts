import { describe, it, expect } from 'vitest';
import { buildSystemContext } from './aiService';
import {
  DEFAULT_ASSETS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_BUDGET_SCHEDULE,
  DEFAULT_FAMILY_PROFILE,
  DEFAULT_INCOME_CATEGORIES,
} from '../data/defaultInputs';
import { generateResolvedMonthlyDb } from '../engines/databaseResolver';
import type { AppState } from '../types/finance';
import type { BudgetRatioScheduleItem } from '../types/budget';

const createTestState = (): AppState => {
  const profile = {
    ...DEFAULT_FAMILY_PROFILE,
    planningStartMonth: 11,
    planningStartYear: 2026,
    planningEndMonth: 12,
    planningEndYear: 2028,
    husbandName: 'Hoài Phước',
    wifeName: 'Diệu Hồng',
    startingCapital: 0,
  };

  const budgetSchedule: BudgetRatioScheduleItem[] = [
    ...DEFAULT_BUDGET_SCHEDULE,
    {
      id: 'sched-t11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      ratios: [],
      rootGroups: [
        {
          id: 'group_housing_11',
          groupId: 'housing_basic',
          name: 'Chi tiêu cần thiết',
          classification: 'expense',
          ratioPercent: 20,
          isActive: true,
          children: [
            {
              id: 'item_rent_2026',
              name: 'Thuê nhà & Sinh hoạt cố định',
              ratioPercent: 10,
              isActive: true,
            },
          ],
        },
        {
          id: 'group_invest_11',
          groupId: 'future_investing',
          name: 'Đầu tư tăng trưởng',
          classification: 'investment',
          ratioPercent: 60,
          isActive: true,
          children: [],
        },
        {
          id: 'group_saving_11',
          groupId: 'saving_goals',
          name: 'Tiết kiệm mục tiêu',
          classification: 'savings',
          ratioPercent: 20,
          isActive: true,
          children: [],
        },
      ],
    } as unknown as BudgetRatioScheduleItem,
  ];

  // Income differs dramatically between T11/2026 (464.42 triệu) and T12/2028 (55 triệu)
  // to verify buildSystemContext does NOT leak tail projection rows into current observation context.
  const incomeSchedule = [
    {
      id: 'inc-2026-11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      incomeMonthly: 464.42,
      note: 'Thu nhập tháng 11/2026',
    },
    {
      id: 'inc-2027-01',
      effectiveMonth: 1,
      effectiveYear: 2027,
      incomeMonthly: 55,
      note: 'Thu nhập giai đoạn sau',
    },
  ];

  const expenseSchedule = [
    {
      id: 'exp-2026-11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      endMonth: 11,
      endYear: 2026,
      categories: {
        item_rent_2026: 49.36,
      },
      note: 'Chi tiêu thực tế tháng 11/2026',
    },
    {
      id: 'exp-2027-01',
      effectiveMonth: 1,
      effectiveYear: 2027,
      categories: {
        item_rent_2026: 48.34,
      },
      note: 'Chi tiêu dự kiến 2027+',
    },
  ];

  const resolved = generateResolvedMonthlyDb(
    profile,
    incomeSchedule,
    budgetSchedule,
    expenseSchedule,
    DEFAULT_ASSETS,
    DEFAULT_ASSUMPTIONS,
    []
  );

  return {
    profile,
    incomeCategories: DEFAULT_INCOME_CATEGORIES,
    incomeSchedule,
    budgetSchedule,
    expenseSchedule,
    lifeStages: [],
    lifeEvents: [],
    assets: DEFAULT_ASSETS,
    assumptions: DEFAULT_ASSUMPTIONS,
    investmentDeals: [],
    savingsDeposits: [],
    sinkingFunds: [
      {
        id: 'sf_baby',
        name: 'Quỹ Sinh Con 2027',
        targetAssetType: 'fx_reserve_usd',
        targetAmount: 100,
        initialDeposit: 40,
        monthlyContribution: 10,
        interestRateAnnual: 5,
        termMonths: 3,
        startMonth: 10,
        startYear: 2026,
        status: 'active',
      },
    ],
    debts: [],
    fundTransfers: [],
    insurancePolicies: [],
    lifestyleAssets: [],
    toolConfigs: {},
    systemLogs: [],
    resolvedMonthlyDb: resolved.list,
    resolvedMonthlyDbMap: resolved.map,
  };
};

describe('aiService buildSystemContext period accuracy', () => {
  it('grounds numbers in selectedPeriodKey (T11/2026) instead of tail projection slice', () => {
    const state = createTestState();
    const prompt = buildSystemContext(state, false, '2026-11');

    expect(prompt).toContain('Tháng 11/2026 (2026-11)');
    expect(prompt).toContain('464.42 triệu');
    expect(prompt).toContain('49.36 triệu');
    expect(prompt).toContain('415.06 triệu');
    expect(prompt).toContain('Thuê nhà & Sinh hoạt cố định (Chi tiêu cần thiết): Thực chi 49.36 triệu');
    expect(prompt).toContain('[KỲ ĐANG XEM]');

    // History section must end at 2026-11 and not mix 2028 tail actuals as current history
    const historyBlock = prompt.split('2. LỊCH SỬ DÒNG TIỀN CÁC THÁNG GẦN ĐÂY')[1].split('3. DỰ PHÓNG')[0];
    expect(historyBlock).toContain('Tháng 11/2026 (2026-11) [KỲ ĐANG XEM]');
    expect(historyBlock).not.toContain('2028');
  });

  it('computes sinking fund simulated balance at observation period instead of stale currentBalance', () => {
    const state = createTestState();
    const prompt = buildSystemContext(state, false, '2026-11');

    // initialDeposit=40 + T10 contribution 10 + T11 contribution 10 = at least 60 triệu
    expect(prompt).toContain('Quỹ Sinh Con 2027 (Đang tích lũy): Hiện có 60');
  });
});
