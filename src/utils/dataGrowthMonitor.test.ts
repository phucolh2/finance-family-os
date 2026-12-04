import { describe, it, expect } from 'vitest';
import { computeDataGrowthMetrics } from './dataGrowthMonitor';
import { DEFAULT_FAMILY_PROFILE, DEFAULT_ASSUMPTIONS } from '../data/defaultInputs';
import type { AppState } from '../types/finance';

describe('computeDataGrowthMetrics', () => {
  it('excludes derived resolvedMonthlyDb caches and measures serialized payload accurately', () => {
    const mockState = {
      profile: DEFAULT_FAMILY_PROFILE,
      assumptions: DEFAULT_ASSUMPTIONS,
      incomeSchedule: [],
      budgetSchedule: [],
      expenseSchedule: [],
      lifeEvents: [],
      assets: [],
      investmentDeals: [],
      savingsDeposits: [],
      sinkingFunds: Array.from({ length: 100 }, (_, i) => ({
        id: `sf_${i}`,
        name: `Quỹ ${i + 1}`,
        targetAssetType: 'real_estate' as const,
        targetAmount: 500,
        initialDeposit: 10,
        monthlyContribution: 2,
        interestRateAnnual: 5.5,
        termMonths: 6,
        sourceOfFund: 'saving' as const,
        startMonth: 11,
        startYear: 2026,
        status: 'active' as const,
      })),
      debts: [],
      projectionAdjustments: [],
      lifeStages: [],
      fundTransfers: [],
      resolvedMonthlyDb: Array.from({ length: 400 }, (_, i) => ({ periodKey: `2026-${i}` })) as any,
    } as unknown as AppState;

    const metrics = computeDataGrowthMetrics(mockState);
    expect(metrics.counts.sinkingFunds).toBe(100);
    expect(metrics.sinkingFundsKB).toBeGreaterThan(20);
    expect(metrics.usagePercent).toBeLessThan(15);
    expect(metrics.status).toBe('healthy');
  });
});
