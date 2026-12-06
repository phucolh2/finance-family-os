import type { AppState } from '../types/finance';
import { runProjection } from '../engines/projectionEngine';

export interface MonthlyDigestPillar {
  name: string;
  shortName: string;
  classification: 'expense' | 'investment' | 'savings' | 'debt_reserve';
  budget: number;
  actual: number;
  color: string;
  unit: 'triệu';
}

export interface MonthlyDigestMetrics {
  currentYear: number;
  currentMonth: number;
  activePeriodKey: string;
  prevPeriodKey: string;
  totalIncome: number;
  prevIncome: number;
  incomeDiff: number;
  totalActualExpense: number;
  prevExpense: number;
  expenseDiff: number;
  budgetExpenseTarget: number;
  budgetInvestTarget: number;
  budgetSavingTarget: number;
  budgetReserveTarget: number;
  totalInvested: number;
  totalSaved: number;
  debtPaid: number;
  liquidityMonthly: number;
  cashflowSurplus: number;
  savingsRate: number;
  netWorth: number;
  prevNetWorth: number;
  netWorthDiff: number;
  healthScore: number;
  pillarsData: MonthlyDigestPillar[];
}

export function resolveActiveMonthYear(selectedPeriodKey?: string): {
  currentYear: number;
  currentMonth: number;
  activePeriodKey: string;
  prevPeriodKey: string;
} {
  let y = new Date().getFullYear();
  let m = new Date().getMonth() + 1;
  if (selectedPeriodKey) {
    const parts = selectedPeriodKey.split('-');
    if (parts.length === 2) {
      const py = parseInt(parts[0], 10);
      const pm = parseInt(parts[1], 10);
      if (Number.isFinite(py) && Number.isFinite(pm) && pm >= 1 && pm <= 12) {
        y = py;
        m = pm;
      }
    }
  }
  const activePeriodKey = `${y}-${String(m).padStart(2, '0')}`;
  const prevM = m === 1 ? 12 : m - 1;
  const prevY = m === 1 ? y - 1 : y;
  const prevPeriodKey = `${prevY}-${String(prevM).padStart(2, '0')}`;

  return {
    currentYear: y,
    currentMonth: m,
    activePeriodKey,
    prevPeriodKey,
  };
}

/**
 * Tính toán đồng nhất toàn bộ chỉ số tổng kết tháng cho Báo cáo Hàng tháng & Thẻ Tóm tắt Vợ Chồng.
 */
export function computeMonthlyDigestMetrics(
  state: AppState,
  selectedPeriodKey?: string
): MonthlyDigestMetrics {
  const { currentYear, currentMonth, activePeriodKey, prevPeriodKey } =
    resolveActiveMonthYear(selectedPeriodKey);

  const projection = runProjection({
    profile: state.profile,
    incomeSchedule: state.incomeSchedule,
    budgetSchedule: state.budgetSchedule,
    lifeEvents: state.lifeEvents,
    assets: state.assets,
    assumptions: state.assumptions,
    investmentDeals: state.investmentDeals,
    savingsDeposits: state.savingsDeposits,
    sinkingFunds: state.sinkingFunds,
    fundTransfers: state.fundTransfers,
    debts: state.debts,
    expenseSchedule: state.expenseSchedule,
    lifeStages: state.lifeStages,
    projectionAdjustments: state.projectionAdjustments,
    observationPeriodKey: activePeriodKey,
  });

  const projRow =
    projection.monthlyRows.find((r) => r.period.key === activePeriodKey) ||
    projection.monthlyRows[0] ||
    null;

  const prevProjRow =
    projection.monthlyRows.find((r) => r.period.key === prevPeriodKey) || null;

  const currDb = state.resolvedMonthlyDbMap?.[activePeriodKey];
  const prevDb = state.resolvedMonthlyDbMap?.[prevPeriodKey];

  const totalIncome = currDb?.income ?? (projRow?.incomeMonthly || 0);
  const prevIncome = prevDb?.income ?? (prevProjRow?.incomeMonthly || 0);
  const incomeDiff = totalIncome - prevIncome;

  const totalActualExpense =
    currDb?.totalActualExpenseMonthly ?? (projRow?.expensesMonthly || 0);
  const prevExpense =
    prevDb?.totalActualExpenseMonthly ?? (prevProjRow?.expensesMonthly || 0);
  const expenseDiff = totalActualExpense - prevExpense;

  const budgetExpenseTarget = currDb?.budgetAmounts?.expense ?? 0;
  const budgetInvestTarget = currDb?.budgetAmounts?.investment ?? 0;
  const budgetSavingTarget = currDb?.budgetAmounts?.saving ?? 0;
  const budgetReserveTarget = currDb?.budgetAmounts?.debt_reserve ?? 0;

  const totalInvested =
    currDb?.investmentFlow?.contribution ?? (projRow?.investmentMonthly || 0);
  const totalSaved = projRow?.savingMonthly || 0;
  const debtPaid = projRow?.debtPaymentMonthly || 0;
  const liquidityMonthly = projRow?.liquidityMonthly || 0;

  const cashflowSurplus = totalIncome - totalActualExpense - debtPaid;
  const savingsRate =
    totalIncome > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((totalSaved +
              totalInvested +
              Math.max(0, cashflowSurplus - totalSaved - totalInvested)) /
              totalIncome) *
              100
          )
        )
      : 0;

  const netWorth = projRow?.nominalNetWorth || 0;
  const prevNetWorth = prevProjRow?.nominalNetWorth || 0;
  const netWorthDiff = netWorth - prevNetWorth;

  const pillarsData: MonthlyDigestPillar[] = [
    {
      name: '1. Chi phí',
      shortName: 'Chi tiêu',
      classification: 'expense',
      budget: budgetExpenseTarget,
      actual: totalActualExpense,
      color: '#f43f5e',
      unit: 'triệu',
    },
    {
      name: '2. Đầu tư',
      shortName: 'Đầu tư',
      classification: 'investment',
      budget: budgetInvestTarget,
      actual: totalInvested,
      color: '#3b82f6',
      unit: 'triệu',
    },
    {
      name: '3. Tiết kiệm',
      shortName: 'Tiết kiệm',
      classification: 'savings',
      budget: budgetSavingTarget,
      actual: totalSaved,
      color: '#10b981',
      unit: 'triệu',
    },
    {
      name: '4. Dự phòng & Nợ',
      shortName: 'Dự phòng',
      classification: 'debt_reserve',
      budget: budgetReserveTarget,
      actual: debtPaid + liquidityMonthly,
      color: '#f59e0b',
      unit: 'triệu',
    },
  ];

  let healthScore = 0;
  if (totalIncome <= 0) {
    healthScore = 50;
  } else {
    const expenseRatio = totalActualExpense / totalIncome;
    if (expenseRatio <= 0.55) healthScore += 35;
    else if (expenseRatio <= 0.7) healthScore += 25;
    else if (expenseRatio <= 0.85) healthScore += 15;
    else healthScore += 5;

    const debtRatio = debtPaid / totalIncome;
    if (debtRatio === 0) healthScore += 25;
    else if (debtRatio <= 0.2) healthScore += 22;
    else if (debtRatio <= 0.35) healthScore += 15;
    else healthScore += 5;

    if (savingsRate >= 30) healthScore += 25;
    else if (savingsRate >= 20) healthScore += 20;
    else if (savingsRate >= 10) healthScore += 12;
    else healthScore += 5;

    if (liquidityMonthly >= totalActualExpense * 3) healthScore += 15;
    else if (liquidityMonthly >= totalActualExpense) healthScore += 10;
    else healthScore += 5;

    healthScore = Math.min(100, Math.max(0, healthScore));
  }

  return {
    currentYear,
    currentMonth,
    activePeriodKey,
    prevPeriodKey,
    totalIncome,
    prevIncome,
    incomeDiff,
    totalActualExpense,
    prevExpense,
    expenseDiff,
    budgetExpenseTarget,
    budgetInvestTarget,
    budgetSavingTarget,
    budgetReserveTarget,
    totalInvested,
    totalSaved,
    debtPaid,
    liquidityMonthly,
    cashflowSurplus,
    savingsRate,
    netWorth,
    prevNetWorth,
    netWorthDiff,
    healthScore,
    pillarsData,
  };
}
