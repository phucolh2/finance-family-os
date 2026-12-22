import type { FamilyProfile, IncomeScheduleItem, LifeEvent, Assumptions, InvestmentDeal, SavingsDeposit, LifeStage, DebtLiability } from '../types/finance';
import type { BudgetRatioScheduleItem, ExpenseScheduleItem } from '../types/budget';
import type { AssetConfig, AssetType } from '../types/portfolio';
import type { ProjectionMonthlyRow, ProjectionYearlyRow, ProjectionOutput, ProjectionAdjustmentRecord } from '../types/projection';
import { generateTimeline } from './timelineEngine';
import { calculateIncome } from './incomeEngine';
import { calculateBudget } from './budgetEngine';
import { calculateCashflow } from './cashflowEngine';

import { calculateFire } from './fireEngine';
import { safeNumber, safeArray, calculatePMT } from '../utils/math';

export interface ProjectionEngineInput {
  profile: FamilyProfile;
  incomeSchedule: IncomeScheduleItem[];
  budgetSchedule: BudgetRatioScheduleItem[];
  expenseSchedule?: ExpenseScheduleItem[];
  lifeEvents: LifeEvent[];
  assets: AssetConfig[];
  assumptions: Assumptions;
  investmentDeals?: InvestmentDeal[];
  savingsDeposits?: SavingsDeposit[];
  sinkingFunds?: import('../types/finance').SinkingFund[];
  debts?: DebtLiability[];
  projectionAdjustments?: ProjectionAdjustmentRecord[];
  lifeStages?: LifeStage[];
  fundTransfers?: import('../types/finance').FundTransfer[];
  observationPeriodKey?: string;
}

/**
 * Pure, deterministic projection engine.
 * Simulates financial timeline month-by-month and aggregates results into yearly summaries.
 */
export function runProjection(input: ProjectionEngineInput): ProjectionOutput {
  const warnings: string[] = [];

  const profile = input.profile;
  const incomeSchedule = safeArray(input.incomeSchedule);
  const budgetSchedule = safeArray(input.budgetSchedule);
  const expenseSchedule = safeArray(input.expenseSchedule);
  const lifeEvents = safeArray(input.lifeEvents);
  // const _assets = safeArray(input.assets);
  const assumptions = input.assumptions;
  const investmentDeals = safeArray(input.investmentDeals);
  const savingsDeposits = safeArray(input.savingsDeposits);
  const sinkingFunds = safeArray(input.sinkingFunds);
  const debts = safeArray(input.debts);
  const projectionAdjustments = safeArray(input.projectionAdjustments);
  // const lifeStages = safeArray(input.lifeStages);
  const fundTransfers = safeArray(input.fundTransfers);

  // 1. Generate monthly timeline
  const timelineResult = generateTimeline({
    planningStartMonth: profile.planningStartMonth,
    planningStartYear: profile.planningStartYear,
    planningEndMonth: profile.planningEndMonth,
    planningEndYear: profile.planningEndYear,
    husbandAgeAtStart: profile.husbandAgeAtStart,
    wifeAgeAtStart: profile.wifeAgeAtStart,
  });

  warnings.push(...timelineResult.warnings);

  if (timelineResult.periods.length === 0) {
    return { monthlyRows: [], yearlyRows: [], warnings };
  }

  // 2. Initialize simulation balances
  const initialCapital = Math.max(0, safeNumber(profile.startingCapital, 0));
  let totalInvestable = initialCapital;
  let currentSavingBalance = 0; // Cumulative Saving balance
  let currentDebtReserveBalance = 0; // Cumulative Debt Reserve balance
  let currentLiquidityBalance = 0; // Cumulative Operational Free Cashflow
  let currentUnallocatedCashBalance = 0; // Cumulative Unallocated Income
  let cumulativeContribution = 0;
  let cumulativePnl = 0;

  const assetAdjustments: Record<AssetType, number> = {
    fx_reserve_usd: 0,
    gold: 0,
    real_estate: 0,
    stocks: 0,
    crypto: 0,
  };

  const sinkingFundStates: Record<string, { buckets: { principal: number; termStart: number; termMonths?: number; interestRateAnnual?: number; contribAmount?: number; _isPendingContrib?: boolean; }[]; balance: number; contribution: number; interest: number; currentMonthlyContrib?: number; currentTerm?: number; currentRate?: number; }> = {};
  const savingsStates: Record<string, { buckets: { principal: number; termStart: number; _isPendingContrib?: boolean }[]; balance: number; contribution: number; interest: number }> = {};
  const debtStates: Record<string, { remainingPrincipal: number }> = {};

  const groupBalances: Record<string, number> = {};
  const monthlyRows: ProjectionMonthlyRow[] = [];

  // 3. Simulation loop
  timelineResult.periods.forEach((period) => {
    // Resolve Income
    const incomeRes = calculateIncome({ period, incomeSchedule });
    warnings.push(...incomeRes.warnings.map(w => `[Thu nhập] ${w}`));

    // Resolve Debt Payments (Dư nợ giảm dần)
    let activeDebtPaymentMonthly = 0;
    let totalDebtPrincipalRemaining = 0;
    let totalDebtInterestPaidMonthly = 0;
    debts.forEach((debt) => {
      if (!debtStates[debt.id]) {
        debtStates[debt.id] = { remainingPrincipal: debt.principal };
      }
      const start = debt.startYear * 12 + debt.startMonth;
      const current = period.year * 12 + period.month;
      const end = start + debt.termMonths;
      const isSettled = debt.status === 'settled';

      if (current >= start && current < end && !isSettled) {
        // Assume fixed monthly payment (PMT)
        const pmt = calculatePMT(debt.principal, debt.interestRateAnnual, debt.termMonths);
        const monthlyInterest = debtStates[debt.id].remainingPrincipal * ((debt.interestRateAnnual / 100) / 12);
        const principalPayment = pmt - monthlyInterest;
        debtStates[debt.id].remainingPrincipal = Math.max(0, debtStates[debt.id].remainingPrincipal - principalPayment);
        activeDebtPaymentMonthly += pmt;
        totalDebtInterestPaidMonthly += monthlyInterest;
        totalDebtPrincipalRemaining += debtStates[debt.id].remainingPrincipal;
      }
    });

    // Do NOT deduct debt payment from income before budgeting.
    // The budget should be calculated on full income.
    const budgetRes = calculateBudget({
      period,
      incomeMonthly: incomeRes.incomeMonthly,
      budgetSchedule,
    });
    warnings.push(...budgetRes.warnings.map(w => `[Ngân sách] ${w}`));

    // Resolve Actual Expenses
    let totalActualExpenseMonthly: number | undefined = undefined;
    const applicableExpenseSchedules = expenseSchedule.filter(
      (s) => s.effectiveYear * 12 + s.effectiveMonth <= period.year * 12 + period.month
    );
    let activeExpenseSchedule: any = null;
    let isEnded = false;
    if (applicableExpenseSchedules.length > 0) {
      applicableExpenseSchedules.sort((a, b) => 
        b.effectiveYear * 12 + b.effectiveMonth - (a.effectiveYear * 12 + a.effectiveMonth)
      );
      activeExpenseSchedule = applicableExpenseSchedules[0];
      isEnded = activeExpenseSchedule.endYear && activeExpenseSchedule.endMonth
        ? (period.year * 12 + period.month > activeExpenseSchedule.endYear * 12 + activeExpenseSchedule.endMonth)
        : false;
      if (!isEnded) {
        if (Object.keys(activeExpenseSchedule.categories).length > 0) {
          totalActualExpenseMonthly = Object.entries(activeExpenseSchedule.categories).reduce((sum: number, [key, val]: [string, any]) => {
            let numVal = safeNumber(val);
            if (numVal === -1) {
              const parts = key.split('/');
              const itemId = parts[parts.length - 1];
              const matched = budgetRes.categories.find(c => c.categoryId === itemId || c.group === itemId);
              numVal = matched ? matched.amountMonthly : 0;
            }
            return sum + numVal;
          }, 0);
        } else {
          let isPastOrCurrent = false;
          if (input.observationPeriodKey) {
            const [obsYearStr, obsMonthStr] = input.observationPeriodKey.split('-');
            const obsMonth = parseInt(obsMonthStr, 10);
            const obsYear = parseInt(obsYearStr, 10);
            if (!isNaN(obsMonth) && !isNaN(obsYear)) {
              isPastOrCurrent = period.year * 12 + period.month <= obsYear * 12 + obsMonth;
            }
          }
          if (isPastOrCurrent) {
            totalActualExpenseMonthly = 0; // YNAB logic: if no expense recorded for past/current, assume unspent (envelope balance remains)
          } else {
            totalActualExpenseMonthly = undefined; // Future: assume budget is perfectly spent
          }
        }
      }
    }

    // Calculate group-level budgets and actual expenses
    const budgetByCategory: Record<string, number> = {};
    budgetRes.categories.forEach(c => {
      budgetByCategory[c.group] = (budgetByCategory[c.group] || 0) + c.amountMonthly;
    });

    const actualByCategory: Record<string, number> = {};
    const realActualByCategory: Record<string, number> = {};
    if (totalActualExpenseMonthly !== undefined && activeExpenseSchedule && !isEnded) {
      Object.entries(activeExpenseSchedule.categories).forEach(([key, val]) => {
        const parts = key.split('/');
        const itemId = parts[parts.length - 1];
        const matched = budgetRes.categories.find(c => c.categoryId === itemId || c.group === itemId);
        const groupId = matched ? matched.group : parts[0];
        
        let numVal = safeNumber(val);
        let realNumVal = numVal;
        if (numVal === -1) {
          numVal = matched ? matched.amountMonthly : 0;
          realNumVal = 0; // -1 means it wasn't tracked, so real actual is 0, but for budget calculation we use the budget amount
        }
        
        actualByCategory[groupId] = (actualByCategory[groupId] || 0) + numVal;
        realActualByCategory[groupId] = (realActualByCategory[groupId] || 0) + realNumVal;
      });
    } else {
      budgetRes.categories.forEach(c => {
        actualByCategory[c.group] = (actualByCategory[c.group] || 0) + c.amountMonthly;
        realActualByCategory[c.group] = 0;
      });
    }

    // Process Track A Life Events into actual expenses
    lifeEvents.forEach(e => {
      if (e.spendingCategory && e.recurringMonthlyImpact) {
        let effectiveMonth = safeNumber(e.month) + 1;
        let effectiveYear = safeNumber(e.year);
        if (effectiveMonth > 12) {
          effectiveMonth = 1;
          effectiveYear += 1;
        }
        
        const startsBeforeOrAtPeriod = (effectiveYear < period.year) || (effectiveYear === period.year && effectiveMonth <= period.month);
        if (!startsBeforeOrAtPeriod) return;
        
        const duration = safeNumber(e.recurringDurationMonths, 0);
        if (duration > 0) {
          let endMonth = effectiveMonth + (duration % 12);
          let endYear = effectiveYear + Math.floor(duration / 12);
          if (endMonth > 12) {
            endMonth -= 12;
            endYear += 1;
          }
          const isBeforeEnd = (period.year < endYear) || (period.year === endYear && period.month < endMonth);
          if (!isBeforeEnd) return;
        }
        
        const parts = e.spendingCategory.split('/');
        const groupId = parts[0];
        const impact = Math.abs(safeNumber(e.recurringMonthlyImpact, 0));
        actualByCategory[groupId] = (actualByCategory[groupId] || 0) + impact;
        realActualByCategory[groupId] = (realActualByCategory[groupId] || 0) + impact;
      }
    });

    // Accumulate unspent budget
    const expenseGroupsList = budgetRes.categories.map(c => c.group);
    const uniqueGroups = Array.from(new Set(expenseGroupsList));
    uniqueGroups.forEach(groupId => {
      const allocated = budgetByCategory[groupId] || 0;
      const actual = actualByCategory[groupId] || 0;
      groupBalances[groupId] = (groupBalances[groupId] || 0) + (allocated - actual);
    });

    // Resolve Cashflow
    const cashflowRes = calculateCashflow({
      period,
      budget: budgetRes,
      lifeEvents,
      actualExpenseMonthly: totalActualExpenseMonthly,
    });
    warnings.push(...cashflowRes.warnings.map(w => `[Dòng tiền] ${w}`));

    // Add budget's debt reserve allocation to the running balance
    currentDebtReserveBalance += safeNumber(cashflowRes.debtReserveMonthly, 0);

    // BỎ QUA - KHÔNG TỰ ĐỘNG TRỪ TIỀN TRẢ NỢ VÀO DÒNG TIỀN (USER TỰ QUẢN LÝ BẰNG CÂY NGÂN SÁCH)
    // Pay active debt from the reserve balance
    // currentDebtReserveBalance -= activeDebtPaymentMonthly;
    //
    // if (currentDebtReserveBalance < 0) {
    //   const deficit = Math.abs(currentDebtReserveBalance);
    //   // Deduct the missing amount from free cashflow (netCashflowMonthly)
    //   cashflowRes.netCashflowMonthly -= deficit;
    //   currentDebtReserveBalance = 0;
    //   
    //   warnings.push(`[Nợ] Bù ${formatMoneyVNDMillionOffline(deficit)} từ dòng tiền tự do do Quỹ dự phòng nợ không đủ trả gốc/lãi tháng này.`);
    // }

    // Handle Life Event balances directly
    const activePeriodEvents = lifeEvents.filter(
      (e) => safeNumber(e.month) === period.month && safeNumber(e.year) === period.year
    );

    // Track B: Process recurring fund impacts (recurringMonthlyImpactFund) over their duration
    const currentMonthValue = period.year * 12 + period.month;
    lifeEvents.forEach(event => {
       if (event.recurringFundingSource && event.recurringMonthlyImpactFund && event.recurringMonthlyImpactFund < 0) {
           let startMonth = event.month + 1;
           let startYear = event.year;
           if (startMonth > 12) { startMonth = 1; startYear += 1; }
           const startMonthValue = startYear * 12 + startMonth;
           
           const duration = event.recurringDurationMonthsFund || 0;
           const endMonthValue = duration > 0 ? startMonthValue + duration : Infinity;
           
           if (currentMonthValue >= startMonthValue && currentMonthValue < endMonthValue) {
               const groupId = event.recurringFundingSource;
               const impact = Math.abs(event.recurringMonthlyImpactFund);
               groupBalances[groupId] = (groupBalances[groupId] || 0) - impact;
           }
       }
    });

    activePeriodEvents.forEach((event) => {
      const amt = event.amount; // âm là chi tiền, dương là nhận tiền
      
      // 1. External sources do not affect family internal pools
      if (event.source === 'external') {
         return; 
      }

      // 2. Determine classification dynamically based on budget definition
      let classification = 'expense'; // default fallback
      if (event.source === 'future_investing' || event.source === 'investment') classification = 'investment';
      else if (event.source === 'safety_reserve') classification = 'savings';
      else if (event.source === 'debt') classification = 'debt_reserve';
      
      const matchedCategory = budgetRes.categories.find(c => c.group === event.source);
      if (matchedCategory?.classification) {
          classification = matchedCategory.classification;
      }

      // 3. Deduct/Add to the correct bucket
      if (classification === 'investment') {
        if (event.type === 'buy_property') {
          assetAdjustments.stocks += amt; 
          assetAdjustments.real_estate -= amt; 
        } else {
          assetAdjustments.stocks += amt;
          totalInvestable = Math.max(0, totalInvestable + amt);
        }
      } else if (classification === 'savings') {
        currentSavingBalance = Math.max(0, currentSavingBalance + amt);
      } else if (classification === 'expense') {
        // Expense unspent budget piles up in Liquidity, so events draw from Liquidity
        currentLiquidityBalance += amt; 
        groupBalances[event.source] = (groupBalances[event.source] || 0) + amt;
      } else if (classification === 'debt_reserve') {
        currentDebtReserveBalance += amt;
      }
    });

    // Process Fund Transfers for abstract buckets and edge cases
    const projActiveBudget = budgetSchedule.length > 0 ? budgetSchedule[budgetSchedule.length - 1] : null;
    const resolveGroupIdProj = (sourceId: string) => {
      const group = projActiveBudget?.rootGroups?.find(g => g.id === sourceId);
      return group?.groupId || sourceId;
    };

    const transfersThisMonth = fundTransfers.filter(t => t.month === period.month && t.year === period.year);
    transfersThisMonth.forEach(t => {
       // --- 1. SOURCE DEDUCTIONS ---
       if (t.sourceType === 'pool' && t.sourceId === 'saving') {
          currentSavingBalance -= t.amount;
       } else if (t.sourceType === 'pool' && t.sourceId === 'debt_reserve') {
          currentDebtReserveBalance -= t.amount;
       } else if (t.sourceType === 'cashflow' && (t.sourceId === 'liquidity' || t.sourceId?.startsWith('liquidity_group_'))) {
          currentLiquidityBalance -= t.amount;
          if (t.sourceId.startsWith('liquidity_group_')) {
             const rawId = t.sourceId.replace('liquidity_group_', '');
             const groupId = resolveGroupIdProj(rawId);
             groupBalances[groupId] = (groupBalances[groupId] || 0) - t.amount;
          }
       } else if (t.sourceType === 'cashflow' && (!t.sourceId || t.sourceId === 'investable')) {
          totalInvestable -= t.amount;
       }

       // --- 2. DESTINATION ADDITIONS ---
       if (t.destinationType === 'cashflow') {
          if (t.destinationId === 'liquidity' || t.destinationId?.startsWith('liquidity_group_')) {
             currentLiquidityBalance += t.amount;
             if (t.destinationId.startsWith('liquidity_group_')) {
                const rawId = t.destinationId.replace('liquidity_group_', '');
                const groupId = resolveGroupIdProj(rawId);
                groupBalances[groupId] = (groupBalances[groupId] || 0) + t.amount;
             }
          } else {
             totalInvestable += t.amount;
          }
       } else if (t.destinationType === 'investment' || t.destinationType === 'sinking_fund') {
          // Any money that lands in an investment deal/fund must be part of the totalInvestable universe.
          totalInvestable += t.amount;
        } else if ((t.destinationType as string) === 'pool' && t.destinationId === 'saving') {
           currentSavingBalance += t.amount;
        } else if ((t.destinationType as string) === 'pool' && t.destinationId === 'debt_reserve') {
           currentDebtReserveBalance += t.amount;
        }
    });

    // We will calculate Active Deal Values up to LAST month, to find unallocated compounding base
    let activeValueUpToLastMonth = 0;
    investmentDeals.forEach(deal => {
      const start = deal.startYear * 12 + deal.startMonth;
      const current = period.year * 12 + period.month;
      const end = deal.status === 'settled' && deal.endYear && deal.endMonth 
        ? deal.endYear * 12 + deal.endMonth 
        : Infinity;
      
      if (current >= start && current <= end) {
        let currentCapital = safeNumber(deal.capital, 0);
        if (deal.withdrawals) {
           deal.withdrawals.forEach(w => {
              if (w.year * 12 + w.month < current) {
                 currentCapital -= w.amount;
              }
           });
        }
        
        const acc = 0;
        activeValueUpToLastMonth += Math.max(0, currentCapital) + acc;
      }
    });

    let activeSavingsPrincipalThisMonth = 0;
    let activeSavingsContrib_saving = 0;
    let activeSavingsMaturedThisMonth_saving = 0;
    let activeSavingsMaturedThisMonth_unallocated = 0;
    let activeSavingsMaturedInterestThisMonth = 0;

    savingsDeposits.forEach((dep) => {
      if (!savingsStates[dep.id]) {
        savingsStates[dep.id] = { buckets: [], balance: 0, contribution: 0, interest: 0 };
      }
      const state = savingsStates[dep.id];
      const depStart = dep.startYear * 12 + dep.startMonth;
      const depEnd = dep.status === 'settled_early' && dep.settledYear && dep.settledMonth
        ? dep.settledYear * 12 + dep.settledMonth
        : Infinity;
      const originalMaturity = depStart + dep.termMonths;
      const current = period.year * 12 + period.month;
      const term = dep.termMonths || 1;

      if (current >= depStart && current <= depEnd) {
        let maturingAmount = 0;
        let maturedInterest = 0;
        
        if (current === depEnd && dep.status === 'settled_early') {
           maturingAmount = state.balance + safeNumber(dep.realizedInterest, 0);
           maturedInterest = safeNumber(dep.realizedInterest, 0);
           state.buckets = [];
           state.interest += safeNumber(dep.realizedInterest, 0);
           state.balance = 0;
        } else {
           // 1. Check matured buckets first before processing same-month withdrawals
           let maturedPool = 0;
           state.buckets = state.buckets.filter(b => {
              if (current - b.termStart === term && current > b.termStart) {
                 const interest = b.principal * ((dep.interestRateAnnual || 0) / 100 / 12) * term;
                 maturedPool += b.principal + interest;
                 maturedInterest += interest;
                 state.interest += interest;
                 return false;
              }
              return true;
           });

           // 2. Process deposits for this period so same-month withdrawals can deduct from them
           let newContrib = 0;
           if (current === depStart) newContrib += (dep.principal || 0);
           
           // Stop contributing when original term is reached
           if (current > depStart && current < originalMaturity) {
               newContrib += (dep.monthlyContribution || 0);
           } else if (current === originalMaturity && (dep.monthlyContribution || 0) > 0) {
               warnings.push(`[Tiết kiệm] Khoản "${dep.name}" đã hết kỳ hạn gốc (${dep.termMonths} tháng). Việc đóng góp hàng tháng (${dep.monthlyContribution}M) sẽ tự động dừng lại.`);
           }

           state.contribution += newContrib;
           if (newContrib > 0) {
              state.buckets.push({ principal: newContrib, termStart: current, _isPendingContrib: true });
              if (dep.pool === 'liquidity') {
                  currentLiquidityBalance -= newContrib;
              }
           }

           // 3. Handle withdrawals in this month (matured pool first, then newest active bucket)
           const currentWithdrawals = (dep.withdrawals || []).filter(w => w.month === period.month && w.year === period.year);
           if (currentWithdrawals.length > 0) {
              currentWithdrawals.forEach(w => {
                 const requested = Math.max(0, safeNumber(w.amount, 0));
                 let amountToDeduct = requested;

                 if (maturedPool > 0 && amountToDeduct > 0) {
                    const takeMatured = Math.min(maturedPool, amountToDeduct);
                    maturedPool -= takeMatured;
                    amountToDeduct -= takeMatured;
                 }

                 if (amountToDeduct > 0) {
                    state.buckets.sort((a, b) => {
                       if (b.termStart !== a.termStart) return b.termStart - a.termStart;
                       return (b._isPendingContrib ? 1 : 0) - (a._isPendingContrib ? 1 : 0);
                    });
                    for (let i = 0; i < state.buckets.length && amountToDeduct > 0; i++) {
                       if (state.buckets[i].principal >= amountToDeduct) {
                          state.buckets[i].principal -= amountToDeduct;
                          amountToDeduct = 0;
                       } else {
                          amountToDeduct -= state.buckets[i].principal;
                          state.buckets[i].principal = 0;
                       }
                    }
                    state.buckets = state.buckets.filter(b => b.principal > 1e-9);
                 }

                 const actualDeducted = Math.max(0, requested - amountToDeduct);
                 maturingAmount += actualDeducted + safeNumber(w.realizedInterest, 0);
                 maturedInterest += safeNumber(w.realizedInterest, 0);
                 state.interest += safeNumber(w.realizedInterest, 0);
              });
           }

           // Clear temporary flag & sweep remaining unwithdrawn matured pool into maturingAmount
           state.buckets.forEach(b => { delete b._isPendingContrib; });
           maturingAmount += maturedPool;
           state.balance = state.buckets.reduce((sum, b) => sum + b.principal, 0);
        }

        if (maturingAmount > 0) {
           if (dep.pool === 'saving') {
               activeSavingsMaturedThisMonth_saving += maturingAmount;
           } else if (dep.pool === 'liquidity') {
               currentLiquidityBalance += maturingAmount;
           } else {
               activeSavingsMaturedThisMonth_unallocated += maturingAmount;
           }
           activeSavingsMaturedInterestThisMonth += maturedInterest;
        }
        
        activeSavingsPrincipalThisMonth += state.balance;
        if (dep.pool === 'saving' && current < originalMaturity && current <= depEnd) {
           activeSavingsContrib_saving += (current === depStart ? (dep.principal + (dep.monthlyContribution||0)) : (dep.monthlyContribution||0));
        }
      }
    });

    let activeSinkingFundsBalance_unallocated = 0;
    let activeSinkingFundsBalance_saving = 0;
    let activeSinkingFundsBalance_debtReserve = 0;
    let activeSinkingFundsBalance_expenseSurplus = 0;
    let activeSinkingFundsContrib_saving = 0;
    
    let sinkingFundMaturedThisMonth_saving = 0;
    let sinkingFundMaturedThisMonth_debtReserve = 0;
    let sinkingFundMaturedThisMonth_unallocated = 0;
    let sinkingFundMaturedInterestThisMonth = 0;

    sinkingFunds.forEach(sf => {
      if (!sinkingFundStates[sf.id]) {
        sinkingFundStates[sf.id] = { 
           buckets: [], balance: 0, contribution: 0, interest: 0,
           currentMonthlyContrib: sf.monthlyContribution || 0,
           currentTerm: sf.termMonths || 1,
           currentRate: sf.interestRateAnnual || 5.5
        };
      }
      const state = sinkingFundStates[sf.id];
      const start = sf.startYear * 12 + sf.startMonth;
      const end = sf.status === 'disbursed' && sf.disbursedYear && sf.disbursedMonth
        ? sf.disbursedYear * 12 + sf.disbursedMonth
        : Infinity;
      const current = period.year * 12 + period.month;
      // const term = sf.termMonths || 1;
      const source = sf.sourceOfFund || (sf.fundType === 'debt_prep' ? 'debt_reserve' : (sf.fundType === 'lifestyle_savings' ? 'expense_surplus' : 'unallocated'));
      
      if (current >= start && current <= end) {
        let withdrawnAmount = 0;
        let rolloverAmount = 0;
        let maturedInterest = 0;
        let newContrib = 0;
        
        if (current === end && sf.status === 'disbursed') {
            withdrawnAmount = state.balance;
            state.buckets = [];
            state.balance = 0;
        } else {
            // 1. Check maturing buckets first before processing same-month withdrawals
            let maturedPool = 0;
            state.buckets = state.buckets.filter(b => {
                const bTerm = b.termMonths ?? (sf.termMonths || 1);
                const bRate = b.interestRateAnnual ?? (sf.interestRateAnnual || 0);
                if (current - b.termStart === bTerm && current > b.termStart) {
                   const interest = b.principal * (bRate / 100 / 12) * bTerm;
                   maturedPool += b.principal + interest;
                   maturedInterest += interest;
                   state.interest += interest;
                   return false;
                }
                return true;
             });

             // 2. Deposit new contributions for this period before withdrawals so same-month withdrawals deduct properly
             if (current === start) {
                newContrib += (sf.initialDeposit || 0);
             }
             let periodContrib = 0;
             let bTerm = sf.termMonths || 1;
             let bRate = sf.interestRateAnnual || 5.5;

             if (current >= start) {
                const pKey = `${period.year}-${String(period.month).padStart(2, '0')}`;
                const pCfg = sf.periodConfigs?.[pKey];

                if (pCfg?.contribution !== undefined) state.currentMonthlyContrib = pCfg.contribution;
                if (pCfg?.termMonths !== undefined) state.currentTerm = pCfg.termMonths;
                if (pCfg?.interestRateAnnual !== undefined) state.currentRate = pCfg.interestRateAnnual;

                periodContrib = state.currentMonthlyContrib || 0;
                newContrib += periodContrib;

                bTerm = state.currentTerm || 1;
                bRate = state.currentRate || 5.5;
             }

             state.contribution += newContrib;

             if (newContrib > 0) {
                state.buckets.push({
                   principal: newContrib,
                   termStart: current,
                   termMonths: bTerm,
                   interestRateAnnual: bRate,
                   contribAmount: periodContrib,
                   _isPendingContrib: true,
                });
             }

            // 3. Handle withdrawals in this month (matured pool first, then newest active bucket)
            const currentWithdrawals = (sf.withdrawals || []).filter(w => w.month === period.month && w.year === period.year);
            if (currentWithdrawals.length > 0) {
               currentWithdrawals.forEach(w => {
                  const requested = Math.max(0, safeNumber(w.amount, 0));
                  let amountToDeduct = requested;

                  if (maturedPool > 0 && amountToDeduct > 0) {
                     const takeMatured = Math.min(maturedPool, amountToDeduct);
                     maturedPool -= takeMatured;
                     amountToDeduct -= takeMatured;
                  }

                  if (amountToDeduct > 0) {
                     state.buckets.sort((a, b) => {
                        if (b.termStart !== a.termStart) return b.termStart - a.termStart;
                        return (b._isPendingContrib ? 1 : 0) - (a._isPendingContrib ? 1 : 0);
                     });
                     for (let i = 0; i < state.buckets.length && amountToDeduct > 0; i++) {
                        if (state.buckets[i].principal >= amountToDeduct) {
                           const residual = state.buckets[i].principal - amountToDeduct;
                           state.buckets[i].principal = residual > 1e-9 ? residual : 0;
                           if (!state.buckets[i]._isPendingContrib && residual > 1e-9) {
                              state.buckets[i].termStart = current;
                           }
                           amountToDeduct = 0;
                        } else {
                           amountToDeduct -= state.buckets[i].principal;
                           state.buckets[i].principal = 0;
                        }
                     }
                     state.buckets = state.buckets.filter(b => b.principal > 1e-9);
                  }

                  const actualDeducted = Math.max(0, requested - amountToDeduct);
                  withdrawnAmount += actualDeducted + safeNumber(w.realizedInterest, 0);
                  maturedInterest += safeNumber(w.realizedInterest, 0);
                  state.interest += safeNumber(w.realizedInterest, 0);
               });
            }

            // 4. Combine remaining same-month contribution and leftover matured rollover
            let remainingContrib = 0;
            state.buckets = state.buckets.filter(b => {
               if (b._isPendingContrib) {
                  remainingContrib += b.principal;
                  return false;
               }
               return true;
            });
            rolloverAmount = maturedPool;

            const combined = remainingContrib + rolloverAmount;
            if (combined > 1e-9) {
               state.buckets.push({
                  principal: combined,
                  termStart: current,
                  termMonths: bTerm,
                  interestRateAnnual: bRate,
                  contribAmount: periodContrib,
               });
            }

            state.balance = state.buckets.reduce((sum, b) => sum + b.principal, 0);
        }
        if (withdrawnAmount > 0) {
           if (source === 'saving') {
               sinkingFundMaturedThisMonth_saving += withdrawnAmount;
           } else if (source === 'debt_reserve') {
               sinkingFundMaturedThisMonth_debtReserve += withdrawnAmount;
           } else if (source?.startsWith('expense_surplus')) {
               currentLiquidityBalance += withdrawnAmount;
           } else {
               sinkingFundMaturedThisMonth_unallocated += withdrawnAmount;
           }
        }
        
        sinkingFundMaturedInterestThisMonth += maturedInterest;
        
        if (source === 'unallocated' || source === 'investment') {
          activeSinkingFundsBalance_unallocated += state.balance;
          if (current < end) {
              if (source === 'unallocated') currentUnallocatedCashBalance -= newContrib;
              else totalInvestable -= newContrib;
          }
        } else if (source === 'saving') {
          activeSinkingFundsBalance_saving += state.balance;
          if (current < end) activeSinkingFundsContrib_saving += newContrib;
        } else if (source === 'debt_reserve') {
          activeSinkingFundsBalance_debtReserve += state.balance;
          if (current < end) currentDebtReserveBalance -= newContrib;
        } else if (source?.startsWith('expense_surplus')) {
          activeSinkingFundsBalance_expenseSurplus += state.balance;
          if (current < end) currentLiquidityBalance -= newContrib;
        }
      }
    });

    currentDebtReserveBalance += sinkingFundMaturedThisMonth_debtReserve;

    if (currentDebtReserveBalance < 0) {
      const deficit = Math.abs(currentDebtReserveBalance);
      cashflowRes.netCashflowMonthly -= deficit;
      currentDebtReserveBalance = 0;
      warnings.push(`[Dự phòng] Tháng ${period.month}/${period.year}: Quỹ Dự phòng (Sinking Fund) thiếu hụt ${deficit.toFixed(1)} tr. Đã tự động trừ vào dòng tiền tự do (Cashflow). Bạn có thể điều chỉnh ngân sách thủ công để bù đắp.`);
    }

    // const _unallocatedForCompounding = Math.max(0, totalInvestable - activeValueUpToLastMonth - activeSavingsPrincipalThisMonth - activeSinkingFundsBalance_unallocated);

    // Evaluate adjustments for the current month

    let manualAnnualProfit = 0;
    let manualMonthlyProfit = 0;
    let manualOneTimeProfit = 0;
    let hasManualInvestmentAdj = false;

    for (const adj of projectionAdjustments) {
      const isWithinPeriod = (period.year > adj.startYear || (period.year === adj.startYear && period.month >= adj.startMonth)) &&
                             (period.year < adj.endYear || (period.year === adj.endYear && period.month <= adj.endMonth));
      if (isWithinPeriod) {
        if (adj.adjustedSavingRate != null) { /* no longer used */ }
        if (adj.annualInvestmentProfit != null || adj.monthlyInvestmentProfit != null || adj.oneTimeInvestmentProfit != null) {
          hasManualInvestmentAdj = true;
          if (adj.annualInvestmentProfit) manualAnnualProfit += adj.annualInvestmentProfit;
          if (adj.monthlyInvestmentProfit) manualMonthlyProfit += adj.monthlyInvestmentProfit;
          if (adj.oneTimeInvestmentProfit && period.month === adj.startMonth && period.year === adj.startYear) {
            manualOneTimeProfit += adj.oneTimeInvestmentProfit;
          }
        }
      }
    }

    const savingMonthlyContribution = cashflowRes.savingMonthly - activeSinkingFundsContrib_saving - activeSavingsContrib_saving;
    currentSavingBalance = currentSavingBalance + savingMonthlyContribution + activeSavingsMaturedThisMonth_saving + sinkingFundMaturedThisMonth_saving;

    const monthlyContribution = cashflowRes.investmentMonthly;
    
    // Calculate generic investment profit (on unallocated cash only)
    let genericPnl = 0;
    if (hasManualInvestmentAdj) {
      genericPnl = (manualAnnualProfit / 12) + manualMonthlyProfit + manualOneTimeProfit;
    }
    
    // Calculate specific deals PnL for THIS month
    let totalDealPnlThisMonth = 0;
    const dealSettleNotes: string[] = [];
    
    investmentDeals.forEach(deal => {
      const start = deal.startYear * 12 + deal.startMonth;
      const current = period.year * 12 + period.month;
      const end = deal.status === 'settled' && deal.endYear && deal.endMonth 
        ? deal.endYear * 12 + deal.endMonth 
        : Infinity;

      if (current >= start && current <= end) {
        // (Linear interpolation of realizedProfit removed per user request)
        
        // --- NEW: Handle Cash Flow ---
        if ((deal.dealType === 'cash_flow' || deal.realEstateType === 'cash_flow') && deal.cashflowYieldAnnual && current > start) {
           let currentCapital = safeNumber(deal.capital, 0);
           if (deal.withdrawals) {
              deal.withdrawals.forEach(w => {
                 if (w.year * 12 + w.month < current) currentCapital -= w.amount;
              });
           }
           const monthlyYield = (deal.cashflowYieldAnnual / 100) / 12;
           if (!deal.cashflowTrackedInIncome) {
             totalDealPnlThisMonth += Math.max(0, currentCapital) * monthlyYield;
           }
        }

        // --- NEW: Handle Partial Withdrawals Profit ---
        if (deal.withdrawals) {
           deal.withdrawals.forEach(w => {
              if (w.year === period.year && w.month === period.month) {
                 totalDealPnlThisMonth += safeNumber(w.realizedProfit, 0);
              }
           });
        }

        // --- NEW: Handle Cashflow Events (Dividends) ---
        if (deal.cashflowEvents) {
           deal.cashflowEvents.forEach(e => {
              if (e.year === period.year && e.month === period.month) {
                 totalDealPnlThisMonth += safeNumber(e.amount, 0);
              }
           });
        }
      }

      if (deal.status === 'settled' && deal.endMonth === period.month && deal.endYear === period.year) {
        const profit = safeNumber(deal.realizedProfit, 0);
        dealSettleNotes.push(`Tất toán toàn bộ ${deal.name}: ${profit >= 0 ? `Lãi +` : `Lỗ `}${String(profit)}M`);
        totalDealPnlThisMonth += profit;
      }
      
      if (deal.withdrawals) {
        deal.withdrawals.forEach(w => {
           if (w.year === period.year && w.month === period.month) {
              const profit = w.realizedProfit || 0;
              dealSettleNotes.push(`Rút một phần ${deal.name}: Gốc ${w.amount}M, ${profit >= 0 ? `Lãi +` : `Lỗ `}${profit}M`);
           }
        });
      }
      
      if (deal.cashflowEvents) {
        deal.cashflowEvents.forEach(e => {
           if (e.year === period.year && e.month === period.month) {
              dealSettleNotes.push(`Nhận cổ tức ${deal.name}: ${e.type === 'cash_dividend' ? 'Tiền mặt' : 'Cổ phiếu'} +${e.amount}M`);
           }
        });
      }
    });

    const investmentPnl = genericPnl + totalDealPnlThisMonth;
    const previousTotalInvestable = totalInvestable;
    
    // Unspent budget and recurring cash flow impacts flow into Liquidity (Operational Cash)
    currentLiquidityBalance += cashflowRes.unspentExpense + cashflowRes.lifeEventImpactMonthly;
    currentUnallocatedCashBalance += cashflowRes.unallocatedIncome;

    // For unallocated matured funds, they flow into totalInvestable
    totalInvestable += monthlyContribution + investmentPnl + activeSavingsMaturedThisMonth_unallocated + sinkingFundMaturedThisMonth_unallocated;

    // Derived actual monthly rate based on custom profit
    // const _actualInvestmentRateMonthly = previousTotalInvestable > 0 ? investmentPnl / previousTotalInvestable : 0;

    const assetBalances: Record<AssetType, number> = { fx_reserve_usd: 0, gold: 0, real_estate: 0, stocks: 0, crypto: 0 };
    const earmarkedBalances: Record<AssetType, number> = { fx_reserve_usd: 0, gold: 0, real_estate: 0, stocks: 0, crypto: 0 };
    let totalEarmarkedCapital = 0;

    // Distribute accumulated PnL into asset classes
    investmentDeals.forEach((deal) => {
      const start = deal.startYear * 12 + deal.startMonth;
      const current = period.year * 12 + period.month;
      const end = deal.status === 'settled' && deal.endYear && deal.endMonth 
        ? deal.endYear * 12 + deal.endMonth 
        : Infinity;
      
      if (current >= start && current < end) {
        const accumulatedPnl = 0;
        // (Linear interpolation of realizedProfit removed per user request)

        let currentCapital = safeNumber(deal.capital, 0);
        if (deal.withdrawals) {
           deal.withdrawals.forEach(w => {
              if (w.year * 12 + w.month <= current) {
                 currentCapital -= w.amount;
              }
           });
        }
        if (deal.cashflowEvents) {
           deal.cashflowEvents.forEach(e => {
              if (e.type === 'stock_dividend' && (e.year * 12 + e.month <= current)) {
                 currentCapital += e.amount;
              }
           });
        }
        
        assetBalances[deal.assetType] += Math.max(0, currentCapital) + (deal.status === 'settled' ? accumulatedPnl : 0);
      }
    });

    sinkingFunds.forEach(sf => {
       const source = sf.sourceOfFund || (sf.fundType === 'debt_prep' ? 'debt_reserve' : (sf.fundType === 'lifestyle_savings' ? 'expense_surplus' : 'unallocated'));
       const isInvestmentFund = !sf.fundType || sf.fundType === 'investment';
       if (!isInvestmentFund || (source !== 'unallocated' && source !== 'investment')) return;

       const start = sf.startYear * 12 + sf.startMonth;
       const end = sf.status === 'disbursed' && sf.disbursedYear && sf.disbursedMonth
        ? sf.disbursedYear * 12 + sf.disbursedMonth
        : Infinity;
       const current = period.year * 12 + period.month;
       
       if (current >= start && current < end) {
          const state = sinkingFundStates[sf.id] || { balance: 0 };
          earmarkedBalances[sf.targetAssetType] += state.balance;
          totalEarmarkedCapital += state.balance;
       }
    });

    const standardTypes: AssetType[] = ['fx_reserve_usd', 'gold', 'real_estate', 'stocks', 'crypto'];
    standardTypes.forEach((type) => {
      assetBalances[type] = Math.max(0, assetBalances[type] + assetAdjustments[type]);
    });

    const totalActiveCapital = Object.values(assetBalances).reduce((sum, v) => sum + v, 0);
    // totalInvestable đã trừ các khoản góp vào Sinking Funds ở bước trên (nếu nguồn từ đầu tư),
    // nên không trừ trùng totalEarmarkedCapital khi tính tiền mặt đầu tư chưa có kế hoạch.
    const unallocatedCash = Math.max(0, totalInvestable - totalActiveCapital);

    if (totalActiveCapital > totalInvestable + 0.01) {
      warnings.push(`[Đầu tư] Tháng ${String(period.month)}/${String(period.year)}: Tổng vốn thương vụ đang hoạt động (${totalActiveCapital.toFixed(1)}M) vượt quá tổng ngân sách đầu tư khả dụng (${totalInvestable.toFixed(1)}M).`);
    }

    // Calculate savings deposits at this period
    let portfolioSavingsPrincipal = 0;
    let portfolioSavingsInterest = 0;
    let defenseSavingsPrincipal = 0;
    let defenseSavingsInterest = 0;
    
    savingsDeposits.forEach((dep) => {
      const state = savingsStates[dep.id] || { balance: 0, interest: 0 };
      const depStart = dep.startYear * 12 + dep.startMonth;
      const depEnd = dep.status === 'settled_early' && dep.settledYear && dep.settledMonth
        ? dep.settledYear * 12 + dep.settledMonth
        : Infinity;
      const current = period.year * 12 + period.month;
      if (current >= depStart && current <= depEnd) {
        const expectedInterest = state.interest;
        
        if (dep.pool === 'saving') {
          defenseSavingsPrincipal += state.balance;
          defenseSavingsInterest += expectedInterest;
        } else {
          portfolioSavingsPrincipal += state.balance;
          portfolioSavingsInterest += expectedInterest;
        }
      }
    });

    // Savings/Sinking interests are now naturally handled by matured amounts flowing into respective pools
    const totalYieldThisMonth = activeSavingsMaturedInterestThisMonth + sinkingFundMaturedInterestThisMonth;
    
    cumulativeContribution += monthlyContribution;
    cumulativePnl += investmentPnl; // Exclude totalYieldThisMonth (Savings interest) from Portfolio Deal PnL

    const portfolioOutput = {
      assets: {
        fx_reserve_usd: { beginningBalance: 0, contribution: 0, pnl: 0, endingBalance: assetBalances.fx_reserve_usd, earmarkedEndingBalance: earmarkedBalances.fx_reserve_usd, actualReturnApplied: false },
        gold: { beginningBalance: 0, contribution: 0, pnl: 0, endingBalance: assetBalances.gold, earmarkedEndingBalance: earmarkedBalances.gold, actualReturnApplied: false },
        real_estate: { beginningBalance: 0, contribution: 0, pnl: 0, endingBalance: assetBalances.real_estate, earmarkedEndingBalance: earmarkedBalances.real_estate, actualReturnApplied: false },
        stocks: { beginningBalance: 0, contribution: 0, pnl: 0, endingBalance: assetBalances.stocks, earmarkedEndingBalance: earmarkedBalances.stocks, actualReturnApplied: false },
        crypto: { beginningBalance: 0, contribution: 0, pnl: 0, endingBalance: assetBalances.crypto, earmarkedEndingBalance: earmarkedBalances.crypto, actualReturnApplied: false },
      },
      totalBeginningBalance: previousTotalInvestable,
      totalContribution: monthlyContribution,
      totalPnl: investmentPnl + totalYieldThisMonth,
      totalEndingBalance: totalInvestable,
      unallocatedEndingBalance: Math.max(0, unallocatedCash - portfolioSavingsPrincipal),
      savingsBalance: portfolioSavingsPrincipal,
      savingsInterestAccrued: portfolioSavingsInterest,
      defenseSavingsBalance: defenseSavingsPrincipal,
      defenseSavingsInterestAccrued: defenseSavingsInterest,
      cumulativeContribution,
      cumulativePnl,
    };

    // Calculate Net Worth
    const nominalNetWorth = portfolioOutput.totalEndingBalance + currentSavingBalance + activeSinkingFundsBalance_saving + currentLiquidityBalance + currentDebtReserveBalance + activeSinkingFundsBalance_expenseSurplus + activeSinkingFundsBalance_debtReserve + currentUnallocatedCashBalance + activeSinkingFundsBalance_unallocated;

    // Calculate Real Value Today
    const inflationRate = safeNumber(assumptions.generalInflationRateAnnual, 0);
    const inflationRateRate = inflationRate > 1 ? inflationRate / 100 : inflationRate;
    const years = period.index / 12;
    const realNetWorth = nominalNetWorth / Math.pow(1 + inflationRateRate, years);

    // Calculate FIRE Target using fireEngine (Luôn dùng ngân sách phân bổ, không dùng thực tế để tránh sai lệch mục tiêu dài hạn)
    const fireRes = calculateFire({
      expensesMonthly: budgetRes.totalExpenseMonthly,
      netWorth: nominalNetWorth,
      withdrawalRate: 4,
      yearlyRows: [], // resolved at year aggregate step
    });

    const notes = [
      ...activePeriodEvents.map((e) => e.name),
      ...dealSettleNotes
    ];

    // First, ensure no expense group has a negative balance (it gets subsidized by general liquidity)
    const pastBudgets = budgetSchedule
      .filter(s => s.effectiveYear * 12 + s.effectiveMonth <= period.year * 12 + period.month)
      .sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
    const activeBudget = pastBudgets.length > 0 ? pastBudgets[pastBudgets.length - 1] : budgetSchedule[0];
    const expenseGroups = activeBudget?.rootGroups.filter(g => g.isActive && g.classification === 'expense') || [];
    
    expenseGroups.forEach(g => {
      if ((groupBalances[g.groupId] || 0) < 0) {
        groupBalances[g.groupId] = 0;
      }
    });

    // Enforce that group balances sum up to currentLiquidityBalance by distributing any delta (transfers/interests/etc.) proportionally
    const sumGroupBalances = Object.values(groupBalances).reduce((sum, val) => sum + val, 0);
    const delta = currentLiquidityBalance - sumGroupBalances;
    
    if (Math.abs(delta) > 0.001) {
      const getGroupWeight = (g: (typeof expenseGroups)[number]) =>
        budgetByCategory[g.groupId] ??
        (typeof g.fixedAmount === 'number' && Number.isFinite(g.fixedAmount) ? g.fixedAmount : safeNumber(g.ratioPercent));
      const totalWeight = expenseGroups.reduce((sum, g) => sum + getGroupWeight(g), 0);
      
      expenseGroups.forEach(g => {
        const w = getGroupWeight(g);
        const groupRatio = totalWeight > 0 ? w / totalWeight : 0;
        groupBalances[g.groupId] = Math.max(0, (groupBalances[g.groupId] || 0) + delta * groupRatio);
      });
    }

    const savedGroupBalances = { ...groupBalances };
    const savedMonthlyBudget = { ...budgetByCategory };
    const savedMonthlyActual = { ...realActualByCategory };

    const savedSinkingFundBalances: Record<string, number> = {};
    sinkingFunds.forEach(sf => {
      const state = sinkingFundStates[sf.id];
      if (state && state.balance > 0) {
        savedSinkingFundBalances[sf.name] = state.balance;
      }
    });

    monthlyRows.push({
      period,
      incomeMonthly: incomeRes.incomeMonthly,
      expensesMonthly: cashflowRes.expensesMonthly,
      budgetedExpensesMonthly: budgetRes.totalExpenseMonthly,
      investmentMonthly: cashflowRes.investmentMonthly,
      savingMonthly: cashflowRes.savingMonthly,
      debtReserveMonthly: cashflowRes.debtReserveMonthly,
      liquidityMonthly: cashflowRes.unspentExpense + cashflowRes.lifeEventImpactMonthly,
      healthMonthly: 0,

      lifeEventImpactMonthly: cashflowRes.lifeEventImpactMonthly + cashflowRes.oneTimeEventImpact,
      debtPaymentMonthly: activeDebtPaymentMonthly,
      netCashflowMonthly: cashflowRes.netCashflowMonthly,
      liquidityBalance: currentLiquidityBalance,
      unallocatedCashBalance: currentUnallocatedCashBalance,
      healthBalance: 0,
      savingBalance: Math.max(0, currentSavingBalance),
      debtReserveBalance: Math.max(0, currentDebtReserveBalance),
      _rawSavingBalance: currentSavingBalance,
      _rawDebtReserveBalance: currentDebtReserveBalance,
      _rawUnallocatedBalance: currentUnallocatedCashBalance,
      _rawInvestmentBalance: totalInvestable,
      portfolio: portfolioOutput,
      propertyValue: assetBalances.real_estate,
      nominalNetWorth,
      realNetWorth,
      fireTarget: fireRes.fireTarget,
      fireProgress: fireRes.fireProgress,
      fireGap: fireRes.fireGap,
      notes,
      _activeSinkingFundsDebtReserve: activeSinkingFundsBalance_debtReserve,
      _activeSinkingFundsSaving: activeSinkingFundsBalance_saving,
      _activeSinkingFundsExpenseSurplus: activeSinkingFundsBalance_expenseSurplus,
      _activeSinkingFundsUnallocated: activeSinkingFundsBalance_unallocated,
      _totalDebtPrincipalRemaining: totalDebtPrincipalRemaining,
      _totalDebtInterestPaidMonthly: totalDebtInterestPaidMonthly,
      _groupBalances: savedGroupBalances,
      _monthlyBudget: savedMonthlyBudget,
      _monthlyActual: savedMonthlyActual,
      _sinkingFundBalances: savedSinkingFundBalances,
    });
    
    // Attach additional runtime metrics to the row for aggregation later
    const lastRow = monthlyRows[monthlyRows.length - 1];
    lastRow._savingInterestRateAnnual = 0;
    lastRow._customProfit = investmentPnl;
    lastRow._hasManualInvestmentAdj = hasManualInvestmentAdj;
    lastRow._savingPnl = 0;

  });

  // 4. Aggregate monthly rows into yearly rows
  const yearlyRows: ProjectionYearlyRow[] = [];
  const yearsList = Array.from(new Set(monthlyRows.map((r) => r.period.year)));

  yearsList.forEach((yr) => {
    const yearRows = monthlyRows.filter((r) => r.period.year === yr);
    const lastRow = yearRows[yearRows.length - 1];

    const totalIncome = yearRows.reduce((sum, r) => sum + r.incomeMonthly, 0);
    const totalExpenses = yearRows.reduce((sum, r) => sum + r.expensesMonthly, 0);
    const totalBudgetedExpenses = yearRows.reduce((sum, r) => sum + (r.budgetedExpensesMonthly || 0), 0);
    const totalDebtPayment = yearRows.reduce((sum, r) => sum + (r.debtPaymentMonthly || 0), 0);
    const avgInvestment = yearRows.reduce((sum, r) => sum + r.investmentMonthly, 0) / yearRows.length;
    const avgSaving = yearRows.reduce((sum, r) => sum + r.savingMonthly, 0) / yearRows.length;
    const avgDebtReserve = yearRows.reduce((sum, r) => sum + r.debtReserveMonthly, 0) / yearRows.length;
    
    const totalCustomProfit = yearRows.reduce((sum, r) => sum + (r._customProfit ?? 0), 0);
    const avgSavingRate = yearRows.reduce((sum, r) => sum + (r._savingInterestRateAnnual ?? 0), 0) / yearRows.length;
        
    // PCF derived exactly from user request: PCF = lợi nhuận đầu tư hàng tháng + số dư tiết kiệm * 4%
    const avgMonthlyInvestmentProfit = totalCustomProfit / yearRows.length;
    // We assume 4% is an annual Safe Withdrawal Rate for savings, so divide by 12 for monthly PCF
    const pcfFromSaving = (lastRow.savingBalance * 0.04) / 12;
    const passiveCashFlowMonthly = avgMonthlyInvestmentProfit + pcfFromSaving;
    
    // Check if the year used any manual adjustment
    const usedManualAdj = yearRows.some((r) => r._hasManualInvestmentAdj);
    const activeInvestmentRateRate = totalCustomProfit > 0 && lastRow.portfolio.totalEndingBalance > 0 
      ? (totalCustomProfit / lastRow.portfolio.totalEndingBalance) 
      : (assumptions.investmentYieldExpectationAnnual / 100);

    const investmentReturnRateAnnualDisplay = usedManualAdj 
      ? (activeInvestmentRateRate * 100).toFixed(2)
      : assumptions.investmentYieldExpectationAnnual.toString();

    const eventNotes = Array.from(
      new Set(yearRows.flatMap((r) => r.notes).filter(Boolean))
    );

    // Calculate FIRE details for the end-of-year row
    /* const _yearlyFireRes = ... */

    yearlyRows.push({
      year: yr,
      husbandAge: lastRow.period.husbandAge,
      wifeAge: lastRow.period.wifeAge,
      monthlyIncomeEndYear: lastRow.incomeMonthly,
      totalIncomeYearly: totalIncome,
      totalExpensesYearly: totalExpenses,
      budgetedExpensesMonthly: totalBudgetedExpenses / 12,
      totalDebtPaymentYearly: totalDebtPayment,
      averageInvestmentMonthly: avgInvestment,
      averageSavingMonthly: avgSaving,
      averageDebtReserveMonthly: avgDebtReserve,
      investmentReturnRateAnnual: Number(investmentReturnRateAnnualDisplay),
      savingInterestRateAnnual: Number(avgSavingRate.toFixed(2)),

      passiveCashFlowMonthly: passiveCashFlowMonthly,
      endingInvestmentBalance: lastRow.portfolio.totalEndingBalance,
      endingSavingBalance: lastRow.savingBalance,
      endingDebtReserveBalance: lastRow.debtReserveBalance,
      lifeEventNotes: eventNotes,
      nominalNetWorth: lastRow.nominalNetWorth,
      realNetWorth: lastRow.realNetWorth,
      fireTarget: lastRow.fireTarget,
      fireProgress: lastRow.fireProgress,
      notes: eventNotes,
    });
    
  });

  // 5. Run a final pass to evaluate crossing year across the fully populated yearly list
  yearlyRows.forEach((row) => {
    const finalFireRes = calculateFire({
      expensesMonthly: row.budgetedExpensesMonthly || (row.totalExpensesYearly / 12),
      netWorth: row.nominalNetWorth,
      withdrawalRate: 4,
      yearlyRows,
    });
    if (finalFireRes.expectedFireYear) {
      row.notes = Array.from(new Set([...row.notes, `Đạt mốc FIRE dự kiến vào năm ${String(finalFireRes.expectedFireYear)}`]));
    }
  });

  return {
    monthlyRows,
    yearlyRows,
    warnings: Array.from(new Set(warnings)),
  };
}
