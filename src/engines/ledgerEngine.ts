import type { AppState } from '../types/finance';
import type { LedgerEvent } from '../types/ledger';
import { getAssetTypeDisplayName, getFundingSourceDisplayName, getLifeEventOriginLabel } from '../utils/activityLog';

export const buildEventLedger = (state: AppState): LedgerEvent[] => {
  const events: LedgerEvent[] = [];

  const getIncomeTypeLabel = (type?: string) => {
    switch (type) {
      case 'fulltime_salary': return 'Lương fulltime';
      case 'parttime_salary': return 'Lương parttime';
      case 'self_employed': return 'Tự kinh doanh';
      case 'passive_income': return 'Thu nhập thụ động';
      case 'irregular_income': return 'Thu nhập không cố định';
      default: return 'Lương fulltime';
    }
  };

  // 1. Incomes
  if (state.incomeSchedule) {
    state.incomeSchedule.forEach(inc => {
      events.push({
        id: `inc_${inc.id}`,
        category: 'income',
        name: `Thu nhập (${getIncomeTypeLabel(inc.incomeType)}): ${inc.note || 'Không có ghi chú'}`,
        startMonth: inc.effectiveMonth,
        startYear: inc.effectiveYear,
        endMonth: inc.endMonth,
        endYear: inc.endYear,
        status: inc.status || 'active',
        refId: inc.id,
        amountVnd: inc.incomeMonthly,
        note: inc.note
      });
    });
  }

  // 2. Budgets
  if (state.budgetSchedule) {
    state.budgetSchedule.forEach(bud => {
      events.push({
        id: `bud_${bud.id}`,
        category: 'budget_allocation',
        name: `Cơ cấu ngân sách: ${bud.note || 'Thay đổi'}`,
        startMonth: bud.effectiveMonth,
        startYear: bud.effectiveYear,
        endMonth: bud.endMonth,
        endYear: bud.endYear,
        status: bud.status || 'active',
        refId: bud.id,
        note: bud.note
      });
    });
  }

  // 3. Investments (Investment Deals)
  if (state.investmentDeals) {
    state.investmentDeals.forEach(inv => {
      events.push({
        id: `inv_${inv.id}`,
        category: 'investment',
        name: `Đầu tư: ${inv.name}`,
        startMonth: inv.startMonth,
        startYear: inv.startYear,
        endMonth: inv.endMonth,
        endYear: inv.endYear,
        status: inv.status || 'active',
        refId: inv.id,
        amountVnd: inv.capital,
        note: inv.notes
      });
    });
  }

  // 3.5. Savings Deposits
  if (state.savingsDeposits) {
    state.savingsDeposits.forEach(dep => {
      const endMonth = ((dep.startMonth - 1 + dep.termMonths) % 12) + 1;
      const endYear = dep.startYear + Math.floor((dep.startMonth - 1 + dep.termMonths) / 12);
      const sourceLabel = dep.pool === 'idle' ? 'Chưa có kế hoạch' : 'Quỹ tích lũy mục tiêu';
      events.push({
        id: `dep_${dep.id}`,
        category: 'savings',
        name: `Gửi tiết kiệm: ${dep.name} (${dep.termMonths} tháng, Lãi suất ${dep.interestRateAnnual}%/năm)`,
        startMonth: dep.startMonth,
        startYear: dep.startYear,
        endMonth: endMonth,
        endYear: endYear,
        status: dep.status === 'matured' ? 'settled' : 'active',
        refId: dep.id,
        amountVnd: dep.principal,
        sourceLabel,
        note: `Nguồn vốn: ${sourceLabel}`,
      });
    });
  }

  // 3.8. Sinking Funds
  if (state.sinkingFunds) {
    state.sinkingFunds.forEach(sf => {
      const assetLabel = getAssetTypeDisplayName(sf.targetAssetType);
      const sourceLabel = getFundingSourceDisplayName(sf.sourceOfFund);
      const withdrawnTotal = (sf.withdrawals || []).reduce((sum, w) => sum + w.amount, 0);
      const withdrawSummary = withdrawnTotal > 0 ? ` · Đã rút ${withdrawnTotal} tr` : '';
      events.push({
        id: `sf_${sf.id}`,
        category: 'savings',
        name: `Quỹ tích lũy: ${sf.name}`,
        startMonth: sf.startMonth,
        startYear: sf.startYear,
        endMonth: sf.disbursedMonth,
        endYear: sf.disbursedYear,
        status: sf.status === 'disbursed' ? 'settled' : 'active',
        refId: sf.id,
        amountVnd: sf.targetAmount > 0 ? sf.targetAmount : sf.initialDeposit,
        sourceLabel,
        createdBy: sf.createdBy,
        createdAt: sf.createdAt,
        note: `Mục tiêu: ${assetLabel} · Vốn đầu ${sf.initialDeposit ?? 0} tr · Đóng góp ${sf.monthlyContribution} tr/tháng${withdrawSummary}`,
      });
    });
  }

  // 4. Life Events
  if (state.lifeEvents) {
    state.lifeEvents.forEach(evt => {
      const sourceLabel = getFundingSourceDisplayName(evt.source);
      const originLabel = getLifeEventOriginLabel(evt.origin, evt.note);
      events.push({
        id: `evt_${evt.id}`,
        category: 'life_event',
        name: `Sự kiện: ${evt.name}`,
        startMonth: evt.month,
        startYear: evt.year,
        endMonth: evt.endMonth,
        endYear: evt.endYear,
        status: evt.status || 'settled',
        refId: evt.id,
        amountVnd: evt.amount,
        sourceLabel,
        originLabel,
        createdBy: evt.createdBy,
        createdAt: evt.createdAt,
        note: evt.note,
      });
    });
  }

  // Sort chronologically
  events.sort((a, b) => {
    if (a.startYear !== b.startYear) return a.startYear - b.startYear;
    return a.startMonth - b.startMonth;
  });

  return events;
};
