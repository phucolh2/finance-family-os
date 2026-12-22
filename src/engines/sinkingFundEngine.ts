import type { SinkingFund, NonTermInterestRatePeriod } from '../types/finance';
import { calculateNonTermInterest } from '../utils/math';

export interface SinkingFundBucket {
  id: string;
  parentId?: string;
  principal: number;
  termStart: number;
  termMonths: number;
  interestRateAnnual: number;
  periodKey: string;
  contribAmount?: number;
  depositBank?: string;
  rolloverStrategy?: string;
  rolledOverPrincipal?: number;
  rolledOverInterest?: number;
  breakdown?: {
    maturingAmount: number;
    rolledOverPrincipal: number;
    rolledOverInterest: number;
    newContrib: number;
  };
}

interface InternalBucket extends SinkingFundBucket {
  _isPendingContrib?: boolean;
}

interface MaturedPoolItem extends SinkingFundBucket {
  maturedTotal: number;
  interestAccrued: number;
}

interface MaturingBucketEntry {
  principal: number;
  parentId: string;
  depositBank?: string;
  rolloverStrategy?: string;
  rolledOverPrincipal: number;
  rolledOverInterest: number;
}

interface SimulationOptions {
  accrueNonTermCash?: boolean;
  nonTermInterestRateSchedule?: NonTermInterestRatePeriod[];
}

const EPSILON = 1e-9;

function runSinkingFundSimulation(
  fund: SinkingFund,
  targetMonth?: number,
  targetYear?: number,
  options?: SimulationOptions
) {
  const now = new Date();
  const resolvedMonth = targetMonth || (now.getMonth() + 1);
  const resolvedYear = targetYear || now.getFullYear();

  const start = fund.startYear * 12 + fund.startMonth;
  let end = resolvedYear * 12 + resolvedMonth;
  if (fund.status === 'disbursed' && fund.disbursedMonth && fund.disbursedYear) {
    const disbursedTime = fund.disbursedYear * 12 + fund.disbursedMonth;
    if (end > disbursedTime) end = disbursedTime;
  }

  let nonTermCash = 0;
  let buckets: InternalBucket[] = [];
  const autoRefundsByMonth: Record<number, number> = {};
  let totalDeposited = 0;
  let totalDisbursed = 0;

  for (let m = start; m <= end; m++) {
    const yr = Math.floor((m - 1) / 12);
    const mo = ((m - 1) % 12) + 1;
    const periodKey = `${yr}-${String(mo).padStart(2, '0')}`;
    const periodCfg = fund.periodConfigs?.[periodKey];
    const maturingBuckets: MaturingBucketEntry[] = [];
    const maturedCashPool: MaturedPoolItem[] = [];

    if (options?.accrueNonTermCash) {
      const monthlyNonTermRate = [...(options.nonTermInterestRateSchedule || [])]
        .sort((a, b) => (b.startYear * 12 + b.startMonth) - (a.startYear * 12 + a.startMonth))
        .find(s => (s.startYear * 12 + s.startMonth) <= (yr * 12 + mo))?.rateAnnual || 0.1;
      nonTermCash += nonTermCash * (monthlyNonTermRate / 100 / 12);
    }

    // 1. Kiểm tra đáo hạn các sổ kỳ trước tại tháng m
    buckets = buckets.filter(b => {
      if (m - b.termStart === b.termMonths && m > b.termStart) {
        const interest = b.principal * ((b.interestRateAnnual || 0) / 100 / 12) * b.termMonths;
        maturedCashPool.push({
          ...b,
          maturedTotal: b.principal + interest,
          interestAccrued: interest,
        });
        return false;
      }
      return true;
    });

    // 2. Ghi nhận vốn nộp mới trong tháng m trước khi xử lý rút tiền cùng kỳ
    let newContrib = 0;
    if (m === start) newContrib += (fund.initialDeposit || 0);

    const periodContrib = periodCfg?.contribution !== undefined ? periodCfg.contribution : (fund.monthlyContribution || 0);
    if (m >= start) {
      newContrib += periodContrib;
    }

    const bTerm = periodCfg?.termMonths !== undefined ? periodCfg.termMonths : (fund.termMonths !== undefined ? fund.termMonths : 1);
    const bBank = periodCfg?.depositBank !== undefined ? periodCfg.depositBank : fund.depositBank;
    const bStrategy = periodCfg?.rolloverStrategy !== undefined ? periodCfg.rolloverStrategy : fund.rolloverStrategy;
    const bRate = periodCfg?.interestRateAnnual !== undefined ? periodCfg.interestRateAnnual : (fund.interestRateAnnual || 5.5);

    totalDeposited += newContrib;

    if (newContrib > 0) {
      if (bTerm === 0) {
        nonTermCash += newContrib;
      } else {
        buckets.push({
          id: `T${mo}-${yr}_pending`,
          principal: newContrib,
          termStart: m,
          termMonths: bTerm,
          interestRateAnnual: bRate,
          periodKey,
          contribAmount: periodContrib,
          depositBank: bBank,
          rolloverStrategy: bStrategy,
          _isPendingContrib: true,
        });
      }
    }

    // 3. Xử lý rút tiền (không kỳ hạn -> đã đáo hạn -> chưa đáo hạn mới nhất trước)
    const withdrawalsThisMonth = (fund.withdrawals || []).filter(w => w.month === mo && w.year === yr);
    if (withdrawalsThisMonth.length > 0) {
      withdrawalsThisMonth.forEach(w => {
        const requested = Math.max(0, w.amount);
        let amountToDeduct = requested;

        // 3.1 Rút từ nonTermCash trước
        if (nonTermCash >= amountToDeduct) {
          nonTermCash -= amountToDeduct;
          amountToDeduct = 0;
        } else {
          amountToDeduct -= nonTermCash;
          nonTermCash = 0;
        }

        // 3.2 Rút từ maturedCashPool (sổ đã đáo hạn hưởng trọn lãi suất)
        if (amountToDeduct > 0 && maturedCashPool.length > 0) {
          for (let i = 0; i < maturedCashPool.length && amountToDeduct > 0; i++) {
            const item = maturedCashPool[i];
            if (item.maturedTotal >= amountToDeduct) {
              item.maturedTotal -= amountToDeduct;
              amountToDeduct = 0;
            } else {
              amountToDeduct -= item.maturedTotal;
              item.maturedTotal = 0;
            }
          }
        }

        // 3.3 Rút từ các sổ đang gửi chưa đáo hạn, ưu tiên sổ mới gửi nhất (termStart lớn nhất)
        if (amountToDeduct > 0) {
          buckets.sort((a, b) => {
            if (b.termStart !== a.termStart) return b.termStart - a.termStart;
            return (b._isPendingContrib ? 1 : 0) - (a._isPendingContrib ? 1 : 0);
          });
          const newResidualBuckets: InternalBucket[] = [];
          for (let i = 0; i < buckets.length && amountToDeduct > 0; i++) {
            if (buckets[i].principal >= amountToDeduct) {
              const residual = buckets[i].principal - amountToDeduct;
              amountToDeduct = 0;
              if (buckets[i]._isPendingContrib) {
                buckets[i].principal = residual > EPSILON ? residual : 0;
              } else {
                buckets[i].principal = 0;
                if (residual > EPSILON) {
                  newResidualBuckets.push({
                    ...buckets[i],
                    id: `residual_${buckets[i].id}_${m}`,
                    parentId: `Dôi dư từ kỳ T${((buckets[i].termStart - 1) % 12) + 1}/${Math.floor((buckets[i].termStart - 1) / 12)}`,
                    principal: residual,
                    termStart: m,
                    contribAmount: 0,
                  });
                }
              }
            } else {
              amountToDeduct -= buckets[i].principal;
              buckets[i].principal = 0;
            }
          }
          buckets.push(...newResidualBuckets);
          buckets = buckets.filter(b => b.principal > EPSILON);
        }

        totalDisbursed += Math.max(0, requested - amountToDeduct);
      });
    }

    // Tách phần vốn góp mới trong tháng m còn lại sau khi rút
    let remainingNewContrib = 0;
    buckets = buckets.filter(b => {
      if (b._isPendingContrib) {
        remainingNewContrib += b.principal;
        return false;
      }
      return true;
    });

    // 4. Xử lý tái tục cho phần dư còn lại của các sổ đáo hạn
    maturedCashPool.forEach(item => {
      if (item.maturedTotal > EPSILON) {
        let rolloverPrincipal = 0;
        const strat = item.rolloverStrategy || fund.rolloverStrategy;

        const totalMaturedBeforeWithdrawal = item.principal + item.interestAccrued;
        const principalRatio = totalMaturedBeforeWithdrawal > 0 ? (item.principal / totalMaturedBeforeWithdrawal) : 1;
        const remainingPrincipal = item.maturedTotal * principalRatio;
        const remainingInterest = item.maturedTotal - remainingPrincipal;

        if (strat === 'none') {
          nonTermCash += item.maturedTotal;
        } else if (strat === 'principal_only') {
          rolloverPrincipal = remainingPrincipal;
          nonTermCash += remainingInterest;
        } else if (strat === 'return_to_source') {
          autoRefundsByMonth[m] = (autoRefundsByMonth[m] || 0) + item.maturedTotal;
        } else {
          // principal_and_interest
          rolloverPrincipal = item.maturedTotal;
        }

        if (rolloverPrincipal > EPSILON) {
          const pId = `Tái tục từ kỳ T${((item.termStart - 1) % 12) + 1}/${Math.floor((item.termStart - 1) / 12)}`;
          const existing = maturingBuckets.find(x => x.parentId === pId);
          if (existing) {
            existing.principal += rolloverPrincipal;
            existing.rolledOverPrincipal += remainingPrincipal;
            existing.rolledOverInterest += remainingInterest;
          } else {
            maturingBuckets.push({
              principal: rolloverPrincipal,
              parentId: pId,
              depositBank: item.depositBank,
              rolloverStrategy: item.rolloverStrategy,
              rolledOverPrincipal: remainingPrincipal,
              rolledOverInterest: remainingInterest,
            });
          }
        }
      }
    });

    // 5. Gộp phần tái tục + vốn nộp mới còn lại thành sổ của kỳ m
    if (bTerm > 0) {
      let totalMaturing = 0;
      let totalRolledOverPrincipal = 0;
      let totalRolledOverInterest = 0;
      const parentIds: string[] = [];

      maturingBuckets.forEach(mb => {
        totalMaturing += mb.principal;
        totalRolledOverPrincipal += mb.rolledOverPrincipal;
        totalRolledOverInterest += mb.rolledOverInterest;
        if (mb.parentId && !parentIds.includes(mb.parentId)) {
          parentIds.push(mb.parentId);
        }
      });

      const totalPrincipal = totalMaturing + remainingNewContrib;
      const isMerged = maturingBuckets.length > 0;

      if (totalPrincipal > EPSILON) {
        buckets.push({
          id: isMerged ? `T${mo}-${yr}_merged` : `T${mo}-${yr}_new`,
          principal: totalPrincipal,
          termStart: m,
          termMonths: bTerm,
          interestRateAnnual: bRate,
          periodKey,
          contribAmount: periodContrib,
          depositBank: bBank,
          rolloverStrategy: bStrategy,
          parentId: isMerged ? (parentIds.length > 0 ? parentIds.join(', ') : 'Tái tục kỳ trước') : undefined,
          rolledOverPrincipal: isMerged ? totalRolledOverPrincipal : undefined,
          rolledOverInterest: isMerged ? totalRolledOverInterest : undefined,
          breakdown: isMerged ? {
            maturingAmount: totalMaturing,
            rolledOverPrincipal: totalRolledOverPrincipal,
            rolledOverInterest: totalRolledOverInterest,
            newContrib: remainingNewContrib,
          } : undefined,
        });
      }
    } else {
      nonTermCash += maturingBuckets.reduce((sum, mb) => sum + mb.principal, 0);
    }
  }

  const totalPrincipal = buckets.reduce((sum, b) => sum + b.principal, 0);
  const cleanBuckets: SinkingFundBucket[] = buckets.map(({ _isPendingContrib: _, ...rest }) => rest);
  return {
    nonTermCash,
    buckets: cleanBuckets,
    totalPrincipal,
    autoRefundsByMonth,
    totalDeposited,
    totalDisbursed,
    resolvedMonth,
    resolvedYear,
  };
}

export function simulateSinkingFund(fund: SinkingFund, targetMonth?: number, targetYear?: number) {
  const { nonTermCash, buckets, totalPrincipal, autoRefundsByMonth, totalDeposited, totalDisbursed } =
    runSinkingFundSimulation(fund, targetMonth, targetYear);
  return { nonTermCash, buckets, totalPrincipal, autoRefundsByMonth, totalDeposited, totalDisbursed };
}

/**
 * Computes full Sinking Fund balance including non-term interest for UI modules.
 */
export function getSinkingFundSnapshot(
  fund: SinkingFund,
  targetMonth: number,
  targetYear: number,
  nonTermInterestRateSchedule?: NonTermInterestRatePeriod[]
) {
  const sim = runSinkingFundSimulation(fund, targetMonth, targetYear, {
    accrueNonTermCash: true,
    nonTermInterestRateSchedule,
  });

  let totalNonTermInterestForActiveBuckets = 0;
  sim.buckets.forEach(b => {
    const bMonth = ((b.termStart - 1) % 12) + 1;
    const bYear = Math.floor((b.termStart - 1) / 12);
    totalNonTermInterestForActiveBuckets += calculateNonTermInterest(
      b.principal,
      bMonth,
      bYear,
      sim.resolvedMonth,
      sim.resolvedYear,
      nonTermInterestRateSchedule
    );
  });

  const balance = sim.totalPrincipal + sim.nonTermCash + totalNonTermInterestForActiveBuckets;
  const progress = fund.targetAmount > 0 ? (balance / fund.targetAmount) * 100 : 0;

  return {
    balance,
    progress,
    buckets: sim.buckets,
    nonTermCash: sim.nonTermCash,
    totalDisbursed: sim.totalDisbursed,
    autoRefundsByMonth: sim.autoRefundsByMonth,
    totalDeposited: sim.totalDeposited,
  };
}
