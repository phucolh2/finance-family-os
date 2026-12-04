import type { AppState } from '../types/finance';

export const FIRESTORE_DOC_LIMIT_BYTES = 1_048_576; // 1 MiB hard limit per Firestore document

export interface DataGrowthMetrics {
  totalBytes: number;
  totalKB: number;
  limitKB: number;
  usagePercent: number;
  status: 'healthy' | 'warning' | 'critical';
  sinkingFundsBytes: number;
  sinkingFundsKB: number;
  counts: {
    sinkingFunds: number;
    lifeEvents: number;
    budgetSchedules: number;
    expenseSchedules: number;
    systemLogs: number;
  };
}

/**
 * Computes the serialized Cloud Firestore payload size (excluding derived caches
 * stripped by `saveToFirestore`) without mutating state.
 */
export function computeDataGrowthMetrics(state: AppState): DataGrowthMetrics {
  const { resolvedMonthlyDb: _a, resolvedMonthlyDbMap: _b, ...persistedCore } = state as AppState & {
    resolvedMonthlyDb?: unknown;
    resolvedMonthlyDbMap?: unknown;
  };

  let totalBytes = 0;
  let sinkingFundsBytes = 0;

  try {
    const json = JSON.stringify(persistedCore);
    totalBytes = new TextEncoder().encode(json).length;
    const sfJson = JSON.stringify(state.sinkingFunds || []);
    sinkingFundsBytes = new TextEncoder().encode(sfJson).length;
  } catch {
    totalBytes = 0;
    sinkingFundsBytes = 0;
  }

  const usagePercent = Math.min(100, (totalBytes / FIRESTORE_DOC_LIMIT_BYTES) * 100);
  const status: DataGrowthMetrics['status'] =
    usagePercent >= 80 ? 'critical' : usagePercent >= 55 ? 'warning' : 'healthy';

  return {
    totalBytes,
    totalKB: Math.round((totalBytes / 1024) * 10) / 10,
    limitKB: Math.round(FIRESTORE_DOC_LIMIT_BYTES / 1024),
    usagePercent: Math.round(usagePercent * 10) / 10,
    status,
    sinkingFundsBytes,
    sinkingFundsKB: Math.round((sinkingFundsBytes / 1024) * 10) / 10,
    counts: {
      sinkingFunds: state.sinkingFunds?.length || 0,
      lifeEvents: state.lifeEvents?.length || 0,
      budgetSchedules: state.budgetSchedule?.length || 0,
      expenseSchedules: state.expenseSchedule?.length || 0,
      systemLogs: state.systemLogs?.length || 0,
    },
  };
}
