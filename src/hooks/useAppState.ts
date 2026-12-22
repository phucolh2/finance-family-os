import { useState, useEffect, useRef, useCallback } from 'react';
import type { AppState, PersistedAppState, FamilyProfile, IncomeScheduleItem, Assumptions, LifeEvent, InvestmentDeal, SavingsDeposit, SinkingFund } from '../types/finance';
import type { ProjectionAdjustmentRecord } from '../types/projection';
import type { BudgetRatioScheduleItem } from '../types/budget';
import type { AssetConfig } from '../types/portfolio';
import { migrateState, validateAppState } from '../utils/migration';
import { generateResolvedMonthlyDb } from '../engines/databaseResolver';
import { runProjection } from '../engines/projectionEngine';
import { saveCloudSnapshot, type CloudSnapshotItem } from '../services/cloudBackup';
import { loadFromFirestore, loadFromFirestoreStrict, saveToFirestore, subscribeToFirestore } from '../services/firestoreSync';
import { getActiveActor } from '../config/familyMembers';
import {
  resolveActorLabel,
  prependSystemLog,
  getFundingSourceDisplayName,
  getAssetTypeDisplayName,
  getLifeEventOriginLabel,
} from '../utils/activityLog';
import {
  DEFAULT_FAMILY_PROFILE,
  DEFAULT_INCOME_SCHEDULE,
  DEFAULT_BUDGET_SCHEDULE,
  DEFAULT_LIFE_STAGES,
  DEFAULT_ASSETS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_LIFE_EVENTS,
  DEFAULT_INVESTMENT_DEALS,
  DEFAULT_INCOME_CATEGORIES,
  DEFAULT_SINKING_FUNDS,
  EMPTY_INCOME_CATEGORIES,
  EMPTY_INCOME_SCHEDULE,
  EMPTY_BUDGET_SCHEDULE,
  EMPTY_LIFE_STAGES,
  EMPTY_LIFE_EVENTS,
  EMPTY_INVESTMENT_DEALS,
  EMPTY_SINKING_FUNDS,
  EMPTY_ASSETS,
} from '../data/defaultInputs';

const LOCAL_STORAGE_KEY = 'family_finance_os_state';
const CURRENT_SCHEMA_VERSION = 1;

const initialDb = generateResolvedMonthlyDb(
  DEFAULT_FAMILY_PROFILE,
  DEFAULT_INCOME_SCHEDULE,
  DEFAULT_BUDGET_SCHEDULE,
  [], // default empty expense schedule
  DEFAULT_ASSETS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_LIFE_STAGES
);

const INITIAL_APP_STATE: AppState = {
  profile: DEFAULT_FAMILY_PROFILE,
  incomeCategories: DEFAULT_INCOME_CATEGORIES,
  incomeSchedule: DEFAULT_INCOME_SCHEDULE,
  budgetSchedule: DEFAULT_BUDGET_SCHEDULE,
  expenseSchedule: [],
  lifeStages: DEFAULT_LIFE_STAGES,
  lifeEvents: DEFAULT_LIFE_EVENTS,
  assets: DEFAULT_ASSETS,
  assumptions: DEFAULT_ASSUMPTIONS,
  investmentDeals: DEFAULT_INVESTMENT_DEALS,
  savingsDeposits: [],
  sinkingFunds: DEFAULT_SINKING_FUNDS,
  debts: [],
  fundTransfers: [],
  insurancePolicies: [],
  lifestyleAssets: [],
  toolConfigs: {},
  systemLogs: [],
  resolvedMonthlyDb: initialDb.list,
  resolvedMonthlyDbMap: initialDb.map,
};

const emptyDb = generateResolvedMonthlyDb(
  DEFAULT_FAMILY_PROFILE,
  EMPTY_INCOME_SCHEDULE,
  EMPTY_BUDGET_SCHEDULE,
  [],
  EMPTY_ASSETS,
  DEFAULT_ASSUMPTIONS,
  EMPTY_LIFE_STAGES
);

const EMPTY_APP_STATE: AppState = {
  profile: DEFAULT_FAMILY_PROFILE,
  incomeCategories: EMPTY_INCOME_CATEGORIES,
  incomeSchedule: EMPTY_INCOME_SCHEDULE,
  budgetSchedule: EMPTY_BUDGET_SCHEDULE,
  expenseSchedule: [],
  lifeStages: EMPTY_LIFE_STAGES,
  lifeEvents: EMPTY_LIFE_EVENTS,
  assets: EMPTY_ASSETS,
  assumptions: DEFAULT_ASSUMPTIONS,
  investmentDeals: EMPTY_INVESTMENT_DEALS,
  savingsDeposits: [],
  sinkingFunds: EMPTY_SINKING_FUNDS,
  debts: [],
  fundTransfers: [],
  insurancePolicies: [],
  lifestyleAssets: [],
  toolConfigs: {},
  systemLogs: [],
  resolvedMonthlyDb: emptyDb.list,
  resolvedMonthlyDbMap: emptyDb.map,
};

export function useAppState(userId?: string) {
  // Global selected period key for observation
  const [selectedPeriodKey, setSelectedPeriodKeyState] = useState<string | undefined>(() => {
    const now = new Date();
    try {
      const saved = localStorage.getItem('family_selected_period_key');
      if (saved && /^\d{4}-\d{2}$/.test(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  const setSelectedPeriodKey = useCallback((next: React.SetStateAction<string | undefined>) => {
    setSelectedPeriodKeyState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try {
        if (resolved && /^\d{4}-\d{2}$/.test(resolved)) {
          localStorage.setItem('family_selected_period_key', resolved);
        }
      } catch {
        // ignore
      }
      return resolved;
    });
  }, []);

  const updateToolConfig = useCallback((toolKey: string, config: any) => {
    setState((prev) => ({
      ...prev,
      toolConfigs: {
        ...(prev.toolConfigs || {}),
        [toolKey]: config,
      },
    }));
  }, []);

  // Auto-reset observation month when Vite Hot Reload occurs
  useEffect(() => {
    if (import.meta.hot) {
      import.meta.hot.on('vite:beforeUpdate', () => {
        const now = new Date();
        setSelectedPeriodKeyState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`);
      });
    }
  }, []);

  // Tracking the last saved date
  const [lastSaved, setLastSaved] = useState<string>(() => new Date().toISOString());

  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'error' | 'success' | 'synced'>('idle');
  const [isCloudLoading, setIsCloudLoading] = useState(false);

  const [state, setState] = useState<AppState>(INITIAL_APP_STATE);

  // Vận hành 100% trên Cloud Firestore - Không lưu trữ cục bộ (localStorage)
  useEffect(() => {
    try {
      localStorage.removeItem(LOCAL_STORAGE_KEY);
    } catch {}
  }, []);

  const isCloudInitializedRef = useRef(false);
  // Bản JSON của trạng thái đã khớp với Cloud gần nhất (nhận về hoặc đã lưu lên).
  // Dùng so sánh NỘI DUNG thay cho cờ isRemoteUpdate cũ: cờ cũ có thể "nuốt" mất
  // thao tác của người dùng nếu họ chỉnh sửa trong vòng 500ms sau khi nhận dữ liệu từ đối tác.
  const lastCloudJsonRef = useRef<string | null>(null);
  const lastCloudStateRef = useRef<PersistedAppState | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [lastPartnerSync, setLastPartnerSync] = useState<{ by: string; at: string } | null>(null);

  const serializeForCloud = (s: AppState): string => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { resolvedMonthlyDb: _list, resolvedMonthlyDbMap: _map, ...rest } = s;
    return JSON.stringify(rest);
  };

  // Áp dụng dữ liệu nhận từ Cloud vào state cục bộ
  const applyCloudData = (data: PersistedAppState) => {
    const migrated = migrateState(data.data, INITIAL_APP_STATE);
    const dbResult = generateResolvedMonthlyDb(
      migrated.profile, migrated.incomeSchedule, migrated.budgetSchedule, migrated.expenseSchedule,
      migrated.assets, migrated.assumptions, migrated.lifeStages
    );
    migrated.resolvedMonthlyDb = dbResult.list;
    migrated.resolvedMonthlyDbMap = dbResult.map;
    lastCloudJsonRef.current = serializeForCloud(migrated); // Đánh dấu: nội dung này đã có trên Cloud
    lastCloudStateRef.current = data;
    if (data.lastUpdatedBy) {
      setLastPartnerSync({
        by: data.lastUpdatedBy,
        at: data.updatedAt || new Date().toISOString(),
      });
    }
    if (data.updatedAt) {
      setLastSaved(data.updatedAt);
    }
    setState(migrated);
    setSyncStatus('synced');
  };

  // Lắng nghe trạng thái Mạng (Online / Offline)
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (userId) {
        setSyncStatus('syncing');
        loadFromFirestore(userId).then((data) => {
          if (data) applyCloudData(data);
        });
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('error');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Firestore Sync Effect
  useEffect(() => {
    if (!userId) return;

    // Reset khi đổi tài khoản: chưa được phép lưu cho tới khi đọc Cloud thành công
    isCloudInitializedRef.current = false;
    lastCloudJsonRef.current = null;

    let isMounted = true;
    const initCloudSync = async () => {
      setIsCloudLoading(true);
      try {
        const data = await loadFromFirestoreStrict();
        if (!isMounted) return;
        if (data) applyCloudData(data);
        // Chỉ cho phép lưu khi đã ĐỌC THÀNH CÔNG (kể cả khi chưa có tài liệu nào)
        isCloudInitializedRef.current = true;
      } catch (error) {
        // Đọc lỗi (mất mạng / bị từ chối quyền): KHÔNG bật cờ khởi tạo để tránh
        // đè dữ liệu cũ trên máy lên dữ liệu mới của đối tác. Chờ subscription.
        console.error('[Firestore] Initial load failed, waiting for live snapshot:', error);
        if (isMounted) setSyncStatus('error');
      } finally {
        if (isMounted) setIsCloudLoading(false);
      }
    };
    initCloudSync();

    const unsubscribe = subscribeToFirestore(
      userId,
      (data) => {
        if (!isMounted) return;
        applyCloudData(data);
        isCloudInitializedRef.current = true;
      },
      () => {
        if (isMounted) setSyncStatus('error');
      }
    );

    return () => {
      isMounted = false;
      if (unsubscribe) unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // Đã loại bỏ lưu trữ cục bộ (localStorage) - Toàn bộ dữ liệu được quản lý tập trung trên Cloud Firestore

  // 2. Đồng bộ Cloud Firestore 5S 1 LẦN KHI CÓ NGƯỜI THAO TÁC (5000ms debounce/throttle)
  const pendingCloudSyncRef = useRef<{ state: AppState; json: string; firstDirtyTime: number } | null>(null);

  useEffect(() => {
    if (!userId || !isCloudInitializedRef.current) return;

    const json = serializeForCloud(state);
    if (json === lastCloudJsonRef.current) return;

    // Có người thao tác thay đổi dữ liệu -> Đánh dấu đang chờ đồng bộ
    setSyncStatus('syncing');

    const now = Date.now();
    if (!pendingCloudSyncRef.current) {
      pendingCloudSyncRef.current = { state, json, firstDirtyTime: now };
    } else {
      pendingCloudSyncRef.current.state = state;
      pendingCloudSyncRef.current.json = json;
    }

    const performCloudSync = async () => {
      if (!pendingCloudSyncRef.current) return;
      const { state: stateToSync, json: jsonToSync } = pendingCloudSyncRef.current;
      pendingCloudSyncRef.current = null;

      try {
        lastCloudJsonRef.current = jsonToSync;
        const activeRole = getActiveActor();
        const currentActorName = activeRole === 'wife'
          ? (stateToSync.profile?.wifeName ? `Vợ (${stateToSync.profile.wifeName})` : 'Vợ (Diệu Hồng)')
          : (stateToSync.profile?.husbandName ? `Chồng (${stateToSync.profile.husbandName})` : 'Chồng (Hoài Phước)');

        // LƯỚI AN TOÀN CHỐNG GHI ĐÈ (PRE-SYNC SAFETY SNAPSHOT):
        if (
          lastCloudStateRef.current &&
          lastCloudStateRef.current.lastUpdatedBy &&
          !lastCloudStateRef.current.lastUpdatedBy.includes(activeRole === 'wife' ? 'Vợ' : 'Chồng')
        ) {
          const partnerName = lastCloudStateRef.current.lastUpdatedBy;
          saveCloudSnapshot(
            lastCloudStateRef.current,
            partnerName,
            `Bản của ${partnerName} (Lưu tự động trước khi ${activeRole === 'wife' ? 'Vợ' : 'Chồng'} cập nhật)`,
            'pre_sync_safety'
          ).catch(err => console.warn('[CloudBackup] Pre-sync safety snapshot failed:', err));
        }

        // Tự động sao lưu Cloud định kỳ (mỗi 12 tiếng nếu có chỉnh sửa)
        try {
          const lastSnap = Number(localStorage.getItem('family_last_cloud_snap_ts') || 0);
          if (Date.now() - lastSnap > 12 * 3600 * 1000) {
            const timestamp = new Date().toISOString();
            const persisted: PersistedAppState = {
              schemaVersion: CURRENT_SCHEMA_VERSION,
              updatedAt: timestamp,
              data: stateToSync,
            };
            saveCloudSnapshot(persisted, currentActorName, undefined, 'auto_schedule')
              .then(snap => {
                if (snap) localStorage.setItem('family_last_cloud_snap_ts', Date.now().toString());
              })
              .catch(() => {});
          }
        } catch {}

        await saveToFirestore(userId, stateToSync, CURRENT_SCHEMA_VERSION, currentActorName);
        setLastSaved(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        console.error('Failed to save to firestore:', err);
        // Cho phép thử lưu lại ở lần thay đổi kế tiếp
        if (lastCloudJsonRef.current === jsonToSync) lastCloudJsonRef.current = null;
        setSyncStatus('error');
      }
    };

    // ĐỒNG BỘ 5S 1 LẦN:
    // Đảm bảo không ghi liên tục từng phím gõ, mà gom lại đồng bộ mỗi 5s
    const elapsed = now - (pendingCloudSyncRef.current?.firstDirtyTime || now);
    const delay = Math.max(0, 5000 - elapsed);

    const handler = setTimeout(performCloudSync, delay > 0 ? delay : 5000);

    const handleBeforeUnload = () => {
      // Khi người dùng tắt hoặc làm mới trang: đẩy đồng bộ ngay lập tức để không mất thao tác
      if (pendingCloudSyncRef.current) {
        performCloudSync();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      clearTimeout(handler);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, userId]);


  const saveState = (newState: AppState) => {
    const resolvedDb = generateResolvedMonthlyDb(
      newState.profile,
      newState.incomeSchedule,
      newState.budgetSchedule,
      newState.expenseSchedule,
      newState.assets,
      newState.assumptions,
      newState.lifeStages
    );

    const projection = runProjection({
      profile: newState.profile,
      incomeSchedule: newState.incomeSchedule,
      budgetSchedule: newState.budgetSchedule,
      expenseSchedule: newState.expenseSchedule,
      lifeEvents: newState.lifeEvents,
      assets: newState.assets,
      assumptions: newState.assumptions,
      investmentDeals: newState.investmentDeals ?? [],
      savingsDeposits: newState.savingsDeposits ?? [],
      sinkingFunds: newState.sinkingFunds ?? [],
      debts: newState.debts ?? [],
      projectionAdjustments: newState.projectionAdjustments,
      lifeStages: newState.lifeStages,
      fundTransfers: newState.fundTransfers,
    });

    const updatedList = resolvedDb.list.map(dbItem => {
      const projRow = projection.monthlyRows.find(r => r.period.key === dbItem.periodKey);
      if (projRow) {
        const port = projRow.portfolio;
        const invested = newState.assets.reduce((sum, asset) => sum + port.assets[asset.type].endingBalance, 0);
        const planned = newState.assets.reduce((sum, asset) => sum + (port.assets[asset.type].earmarkedEndingBalance ?? 0), 0);
        const idle = port.unallocatedEndingBalance ?? Math.max(0, port.totalEndingBalance - invested - (port.savingsBalance ?? 0));

        return {
          ...dbItem,
          _groupBalances: projRow._groupBalances,
          _monthlyBudget: projRow._monthlyBudget,
          _monthlyActual: projRow._monthlyActual,
          investmentFlow: {
            beginningBalance: port.totalBeginningBalance,
            contribution: port.totalContribution,
            pnl: port.totalPnl,
            endingBalance: port.totalEndingBalance,
            invested,
            planned,
            idle,
          }
        };
      }
      return dbItem;
    });

    const updatedMap: Record<string, typeof resolvedDb.list[0]> = {};
    updatedList.forEach(item => {
      updatedMap[item.periodKey] = item;
    });

    setState({
      ...newState,
      resolvedMonthlyDb: updatedList,
      resolvedMonthlyDbMap: updatedMap,
    });
  };

  const fmtTr = (amount: number) => `${Math.round(Math.abs(amount) * 1000) / 1000} triệu`;

  const getCurrentActorName = (targetState: AppState = state, explicitActor?: string) =>
    resolveActorLabel(targetState.profile, userId, targetState.toolConfigs, explicitActor);

  const appendAuditLog = (
    targetState: AppState,
    action: string,
    module: string,
    description: string,
    options?: { coalesceKey?: string; actor?: string }
  ): AppState => {
    const actor = getCurrentActorName(targetState, options?.actor);
    const existingLogs = targetState.systemLogs || [];
    const top = existingLogs[0];
    if (
      options?.coalesceKey &&
      top &&
      top.actor === actor &&
      top.action === action &&
      top.module === module &&
      top.description.includes(options.coalesceKey)
    ) {
      const elapsed = Date.now() - Date.parse(top.timestamp);
      if (!isNaN(elapsed) && elapsed >= 0 && elapsed < 10_000) {
        const updatedTop = {
          ...top,
          timestamp: new Date().toISOString(),
          description,
        };
        return {
          ...targetState,
          systemLogs: [updatedTop, ...existingLogs.slice(1)],
        };
      }
    }

    return {
      ...targetState,
      systemLogs: prependSystemLog(existingLogs, {
        actor,
        action,
        module,
        description,
      }),
    };
  };

  const updateProfile = (profile: FamilyProfile) => {
    saveState(
      appendAuditLog(
        { ...state, profile },
        'CẬP NHẬT',
        'Hồ sơ gia đình',
        `Cập nhật hồ sơ gia đình (${profile.husbandName || 'Chồng'} & ${profile.wifeName || 'Vợ'}, Giai đoạn ${profile.planningStartMonth}/${profile.planningStartYear}–${profile.planningEndMonth}/${profile.planningEndYear})`,
        { coalesceKey: 'Cập nhật hồ sơ gia đình' }
      )
    );
  };

  const updateAssumptions = (assumptions: Assumptions) => {
    saveState(
      appendAuditLog(
        { ...state, assumptions },
        'CẬP NHẬT',
        'Giả định vĩ mô',
        `Cập nhật giả định: Lạm phát ${assumptions.generalInflationRateAnnual}%/năm, LS tiết kiệm ${assumptions.savingsInterestRateAnnual}%/năm`,
        { coalesceKey: 'Cập nhật giả định:' }
      )
    );
  };

  // Income Schedule Actions
  const addIncomeItem = (item: Omit<IncomeScheduleItem, 'id'>) => {
    const newItem: IncomeScheduleItem = {
      ...item,
      id: `id_${Date.now().toString()}_${Math.random().toString(36).substring(2, 9)}`,
    };

    const updatedSchedule = [...state.incomeSchedule, newItem];

    saveState(
      appendAuditLog(
        {
          ...state,
          incomeSchedule: updatedSchedule,
        },
        'THÊM MỚI',
        'Thu nhập',
        `Thêm nguồn thu "${item.note || item.incomeType}" (${fmtTr(item.incomeMonthly)}/tháng, từ T${item.effectiveMonth}/${item.effectiveYear})`
      )
    );
  };

  const updateIncomeItem = (updated: IncomeScheduleItem) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          incomeSchedule: state.incomeSchedule.map((item) => (item.id === updated.id ? updated : item)),
        },
        'CẬP NHẬT',
        'Thu nhập',
        `Cập nhật nguồn thu "${updated.note || updated.incomeType}" → ${fmtTr(updated.incomeMonthly)}/tháng (T${updated.effectiveMonth}/${updated.effectiveYear})`,
        { coalesceKey: updated.note || updated.incomeType }
      )
    );
  };

  const deleteIncomeItem = (id: string) => {
    const old = state.incomeSchedule.find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          incomeSchedule: state.incomeSchedule.filter((item) => item.id !== id),
        },
        'XÓA',
        'Thu nhập',
        `Xóa nguồn thu "${old?.note || old?.incomeType || id}"${old ? ` (${fmtTr(old.incomeMonthly)}/tháng, T${old.effectiveMonth}/${old.effectiveYear})` : ''}`
      )
    );
  };

  // Budget Schedule Actions
  const addBudgetScheduleItem = (item: Omit<BudgetRatioScheduleItem, 'id'>) => {
    const newItem: BudgetRatioScheduleItem = {
      ...item,
      id: `budget_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };

    let updatedSchedule = [...state.budgetSchedule];
    const newMonthValue = newItem.effectiveYear * 12 + newItem.effectiveMonth;

    // Find the immediately preceding item
    const precedingItems = updatedSchedule.filter(
      (it) => it.effectiveYear * 12 + it.effectiveMonth < newMonthValue
    );

    if (precedingItems.length > 0) {
      precedingItems.sort(
        (a, b) =>
          b.effectiveYear * 12 + b.effectiveMonth - (a.effectiveYear * 12 + a.effectiveMonth)
      );
      const prevItem = precedingItems[0];

      // Only auto-end it if it doesn't already have an end date
      if (!prevItem.endYear) {
        let endMonth = newItem.effectiveMonth - 1;
        let endYear = newItem.effectiveYear;
        if (endMonth === 0) {
          endMonth = 12;
          endYear -= 1;
        }

        const updatedPrevItem: BudgetRatioScheduleItem = {
          ...prevItem,
          endMonth,
          endYear,
          status: 'settled',
        };

        updatedSchedule = updatedSchedule.map((it) =>
          it.id === prevItem.id ? updatedPrevItem : it
        );
      }
    }

    updatedSchedule.push(newItem);

    saveState(
      appendAuditLog(
        {
          ...state,
          budgetSchedule: updatedSchedule,
        },
        'THÊM MỚI',
        'Phân bổ Ngân sách',
        `Tạo mốc phân bổ Ngân sách từ T${newItem.effectiveMonth}/${newItem.effectiveYear}${newItem.note ? ` (${newItem.note})` : ''}`
      )
    );
  };

  const updateBudgetScheduleItem = (updated: BudgetRatioScheduleItem) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          budgetSchedule: state.budgetSchedule.map((item) => (item.id === updated.id ? updated : item)),
        },
        'CẬP NHẬT',
        'Phân bổ Ngân sách',
        `Điều chỉnh Ngân sách kỳ T${updated.effectiveMonth}/${updated.effectiveYear}${updated.note ? ` (${updated.note})` : ''}`,
        { coalesceKey: `T${updated.effectiveMonth}/${updated.effectiveYear}` }
      )
    );
  };

  const deleteBudgetScheduleItem = (id: string) => {
    const old = state.budgetSchedule.find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          budgetSchedule: state.budgetSchedule.filter((item) => item.id !== id),
        },
        'XÓA',
        'Phân bổ Ngân sách',
        `Xóa mốc Ngân sách ${old ? `T${old.effectiveMonth}/${old.effectiveYear}` : id}`
      )
    );
  };

  // Expense Schedule Actions
  const addExpenseScheduleItem = (item: Omit<import('../types/budget').ExpenseScheduleItem, 'id'>) => {
    const newItem: import('../types/budget').ExpenseScheduleItem = {
      ...item,
      id: `expense_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };

    let updatedSchedule = [...state.expenseSchedule];
    const newMonthValue = newItem.effectiveYear * 12 + newItem.effectiveMonth;

    // Find the immediately preceding item
    const precedingItems = updatedSchedule.filter(
      (it) => it.effectiveYear * 12 + it.effectiveMonth < newMonthValue
    );

    if (precedingItems.length > 0) {
      precedingItems.sort(
        (a, b) =>
          b.effectiveYear * 12 + b.effectiveMonth - (a.effectiveYear * 12 + a.effectiveMonth)
      );
      const prevItem = precedingItems[0];

      // Only auto-end it if it doesn't already have an end date
      if (!prevItem.endYear) {
        let endMonth = newItem.effectiveMonth - 1;
        let endYear = newItem.effectiveYear;
        if (endMonth === 0) {
          endMonth = 12;
          endYear -= 1;
        }

        const updatedPrevItem: import('../types/budget').ExpenseScheduleItem = {
          ...prevItem,
          endMonth,
          endYear,
          status: 'settled',
        };

        updatedSchedule = updatedSchedule.map((it) =>
          it.id === prevItem.id ? updatedPrevItem : it
        );
      }
    }

    updatedSchedule.push(newItem);

    saveState(
      appendAuditLog(
        {
          ...state,
          expenseSchedule: updatedSchedule,
        },
        'THÊM MỚI',
        'Chi tiêu định kỳ',
        `Tạo lịch Chi tiêu định kỳ từ T${newItem.effectiveMonth}/${newItem.effectiveYear}${newItem.note ? ` (${newItem.note})` : ''}`
      )
    );
  };

  const updateExpenseScheduleItem = (updated: import('../types/budget').ExpenseScheduleItem) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          expenseSchedule: state.expenseSchedule.map((item) => (item.id === updated.id ? updated : item)),
        },
        'CẬP NHẬT',
        'Chi tiêu định kỳ',
        `Cập nhật Chi tiêu định kỳ T${updated.effectiveMonth}/${updated.effectiveYear}${updated.note ? ` (${updated.note})` : ''}`,
        { coalesceKey: `T${updated.effectiveMonth}/${updated.effectiveYear}` }
      )
    );
  };

  const deleteExpenseScheduleItem = (id: string) => {
    const old = state.expenseSchedule.find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          expenseSchedule: state.expenseSchedule.filter((item) => item.id !== id),
        },
        'XÓA',
        'Chi tiêu định kỳ',
        `Xóa lịch Chi tiêu ${old ? `T${old.effectiveMonth}/${old.effectiveYear}` : id}`
      )
    );
  };

  const updateAssets = (assets: AssetConfig[]) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          assets,
        },
        'CẬP NHẬT',
        'Cơ cấu Tài sản',
        `Cập nhật tỷ trọng / cấu hình ${assets.length} lớp tài sản`,
        { coalesceKey: 'Cập nhật tỷ trọng / cấu hình' }
      )
    );
  };

  // Life Event Actions
  const ensureExpenseScheduleForEvent = (event: LifeEvent, currentSchedules: import('../types/budget').ExpenseScheduleItem[]): import('../types/budget').ExpenseScheduleItem[] => {
    if (!event.recurringMonthlyImpact || event.recurringMonthlyImpact === 0 || !event.spendingCategory) {
      return currentSchedules;
    }

    let targetMonth = event.month + 1;
    let targetYear = event.year;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
    const targetMonthValue = targetYear * 12 + targetMonth;

    // Calculate end boundary if duration is set
    const duration = event.recurringDurationMonths || 0;
    let endMonthValue = Infinity; // default: no end (infinite)
    if (duration > 0) {
      endMonthValue = targetMonthValue + duration; // exclusive end
    }

    const parts = event.spendingCategory.split('/');
    const categoryId = parts.length > 1 ? parts[1] : parts[0];
    const impactAmount = Math.abs(event.recurringMonthlyImpact);
    
    const existsIndex = currentSchedules.findIndex(
      (s) => s.effectiveMonth === targetMonth && s.effectiveYear === targetYear
    );

    const updatedSchedules = [...currentSchedules];

    if (existsIndex === -1) {
      const pastOrActive = currentSchedules.filter(
        (b) => b.effectiveYear * 12 + b.effectiveMonth <= targetMonthValue
      );
      let priorSchedule: import('../types/budget').ExpenseScheduleItem | null = null;
      if (pastOrActive.length > 0) {
        const sorted = [...pastOrActive].sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
        priorSchedule = sorted[sorted.length - 1];
      }
      const newCategories = priorSchedule ? { ...priorSchedule.categories } : {};
      
      const newSchedule: import('../types/budget').ExpenseScheduleItem = {
        id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        effectiveMonth: targetMonth,
        effectiveYear: targetYear,
        categories: newCategories,
        status: 'active',
        note: `Tự động tạo từ sự kiện: ${event.name} (tháng ${event.month}/${event.year})`,
      };
      updatedSchedules.push(newSchedule);
      updatedSchedules.sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
    }

    if (endMonthValue !== Infinity) {
      const endYear = Math.floor((endMonthValue - 1) / 12);
      const endMonth = ((endMonthValue - 1) % 12) + 1;
      const existsEndIndex = updatedSchedules.findIndex(
        (s) => s.effectiveMonth === endMonth && s.effectiveYear === endYear
      );
      if (existsEndIndex === -1) {
        const pastOrActiveEnd = updatedSchedules.filter(
          (b) => b.effectiveYear * 12 + b.effectiveMonth <= endMonthValue
        );
        let priorScheduleEnd: import('../types/budget').ExpenseScheduleItem | null = null;
        if (pastOrActiveEnd.length > 0) {
          const sorted = [...pastOrActiveEnd].sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
          priorScheduleEnd = sorted[sorted.length - 1];
        }
        const newCategoriesEnd = priorScheduleEnd ? { ...priorScheduleEnd.categories } : {};
        
        const newScheduleEnd: import('../types/budget').ExpenseScheduleItem = {
          id: `exp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          effectiveMonth: endMonth,
          effectiveYear: endYear,
          categories: newCategoriesEnd,
          status: 'active',
          note: `Khôi phục sau sự kiện: ${event.name}`,
        };
        updatedSchedules.push(newScheduleEnd);
        updatedSchedules.sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
      }
    }

    return updatedSchedules.map(schedule => {
      const scheduleMonthValue = schedule.effectiveYear * 12 + schedule.effectiveMonth;
      // Only apply within [targetMonthValue, endMonthValue) range
      if (scheduleMonthValue >= targetMonthValue && scheduleMonthValue < endMonthValue) {
         const newCategories = { ...schedule.categories };
         newCategories[categoryId] = (newCategories[categoryId] || 0) + impactAmount;
         
         const isTargetSchedule = scheduleMonthValue === targetMonthValue;
         let note = schedule.note || '';
         if (!isTargetSchedule) {
             note = note ? `${note} (Ảnh hưởng từ: ${event.name} tháng ${event.month}/${event.year})` : `Ảnh hưởng từ: ${event.name} (tháng ${event.month}/${event.year})`;
         } else if (existsIndex !== -1) {
             note = note ? `${note}, cập nhật từ sự kiện: ${event.name} (tháng ${event.month}/${event.year})` : `Tự động cập nhật từ sự kiện: ${event.name} (tháng ${event.month}/${event.year})`;
         }

         return {
            ...schedule,
            categories: newCategories,
            note
         };
      }
      return schedule;
    });
  };

  const revertExpenseScheduleForEvent = (event: LifeEvent, currentSchedules: import('../types/budget').ExpenseScheduleItem[]): import('../types/budget').ExpenseScheduleItem[] => {
    if (!event.recurringMonthlyImpact || event.recurringMonthlyImpact === 0 || !event.spendingCategory) {
      return currentSchedules;
    }

    let targetMonth = event.month + 1;
    let targetYear = event.year;
    if (targetMonth > 12) {
      targetMonth = 1;
      targetYear += 1;
    }
    const targetMonthValue = targetYear * 12 + targetMonth;
    
    // Calculate end boundary if duration is set
    const duration = event.recurringDurationMonths || 0;
    let endMonthValue = Infinity;
    if (duration > 0) {
      endMonthValue = targetMonthValue + duration;
    }
    
    const parts = event.spendingCategory.split('/');
    const categoryId = parts.length > 1 ? parts[1] : parts[0];
    const impactAmount = Math.abs(event.recurringMonthlyImpact);

    return currentSchedules.map(schedule => {
      const scheduleMonthValue = schedule.effectiveYear * 12 + schedule.effectiveMonth;
      if (scheduleMonthValue >= targetMonthValue && scheduleMonthValue < endMonthValue && schedule.categories[categoryId] !== undefined) {
         const newCategories = { ...schedule.categories };
         newCategories[categoryId] = Math.max(0, newCategories[categoryId] - impactAmount);
         
         // Cleanup note if it contains tracking info for this event
         let newNote = schedule.note || '';
         if (newNote.includes(event.name)) {
            newNote = newNote.replace(new RegExp(`[, ]*(Tự động cập nhật từ sự kiện|Ảnh hưởng từ|Hoàn tác)[^\\)]*${event.name}[^\\)]*\\)?`, 'g'), '').trim();
         }
         
         return {
            ...schedule,
            categories: newCategories,
            note: newNote || `Đã hoàn tác sự kiện: ${event.name}`
         };
      }
      return schedule;
    });
  };

  const addLifeEvent = (item: Omit<LifeEvent, 'id'>) => {
    const nowIso = new Date().toISOString();
    const actor = getCurrentActorName();
    const newItem: LifeEvent = {
      ...item,
      origin: item.origin || 'manual',
      createdBy: item.createdBy || actor,
      createdAt: item.createdAt || nowIso,
      id: `event_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };
    const newExpenseSchedules = ensureExpenseScheduleForEvent(newItem, state.expenseSchedule || []);
    const originTag = getLifeEventOriginLabel(newItem.origin, newItem.note);
    const amountDesc =
      newItem.amount !== 0
        ? `${newItem.amount < 0 ? '-' : '+'}${fmtTr(newItem.amount)}`
        : newItem.recurringMonthlyImpact
          ? `${newItem.recurringMonthlyImpact < 0 ? '-' : '+'}${fmtTr(newItem.recurringMonthlyImpact)}/tháng`
          : '0 triệu';

    saveState(
      appendAuditLog(
        {
          ...state,
          lifeEvents: [...state.lifeEvents, newItem],
          expenseSchedule: newExpenseSchedules,
        },
        'THÊM MỚI',
        'Chi tiêu linh hoạt',
        `Tạo sự kiện "${newItem.name}" (${amountDesc}, kỳ T${newItem.month}/${newItem.year}, nguồn: ${getFundingSourceDisplayName(newItem.source)}${originTag ? ` · ${originTag}` : ''})`
      )
    );
  };

  const updateLifeEvent = (updated: LifeEvent) => {
    const nowIso = new Date().toISOString();
    const actor = getCurrentActorName();
    const oldEvent = state.lifeEvents.find(e => e.id === updated.id);
    const enrichedUpdated: LifeEvent = {
      ...updated,
      origin: updated.origin || oldEvent?.origin,
      originDetail: updated.originDetail || oldEvent?.originDetail,
      createdBy: updated.createdBy || oldEvent?.createdBy,
      createdAt: updated.createdAt || oldEvent?.createdAt,
      updatedBy: actor,
      updatedAt: nowIso,
    };
    let newExpenseSchedules = state.expenseSchedule || [];
    if (oldEvent) {
      newExpenseSchedules = revertExpenseScheduleForEvent(oldEvent, newExpenseSchedules);
    }
    newExpenseSchedules = ensureExpenseScheduleForEvent(enrichedUpdated, newExpenseSchedules);

    const amountDesc = `${enrichedUpdated.amount < 0 ? '-' : enrichedUpdated.amount > 0 ? '+' : ''}${fmtTr(enrichedUpdated.amount)}`;
    saveState(
      appendAuditLog(
        {
          ...state,
          lifeEvents: state.lifeEvents.map((item) => (item.id === updated.id ? enrichedUpdated : item)),
          expenseSchedule: newExpenseSchedules,
        },
        'CẬP NHẬT',
        'Chi tiêu linh hoạt',
        `Cập nhật sự kiện "${enrichedUpdated.name}" (${amountDesc}, kỳ T${enrichedUpdated.month}/${enrichedUpdated.year}, nguồn: ${getFundingSourceDisplayName(enrichedUpdated.source)})`,
        { coalesceKey: enrichedUpdated.name }
      )
    );
  };

  const deleteLifeEvent = (id: string) => {
    const oldEvent = state.lifeEvents.find(e => e.id === id);
    let newExpenseSchedules = state.expenseSchedule || [];
    if (oldEvent) {
      newExpenseSchedules = revertExpenseScheduleForEvent(oldEvent, newExpenseSchedules);
    }

    const oldAmtDesc = oldEvent ? `${oldEvent.amount < 0 ? '-' : '+'}${fmtTr(oldEvent.amount)}, kỳ T${oldEvent.month}/${oldEvent.year}, nguồn: ${getFundingSourceDisplayName(oldEvent.source)}` : id;
    saveState(
      appendAuditLog(
        {
          ...state,
          lifeEvents: state.lifeEvents.filter((item) => item.id !== id),
          expenseSchedule: newExpenseSchedules,
        },
        'XÓA',
        'Chi tiêu linh hoạt',
        `Xóa sự kiện "${oldEvent?.name || id}" (${oldAmtDesc})`
      )
    );
  };

  // Investment Deals Actions
  const addInvestmentDeal = (item: Omit<InvestmentDeal, 'id'>) => {
    const newItem: InvestmentDeal = {
      ...item,
      id: `deal_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };
    saveState(
      appendAuditLog(
        {
          ...state,
          investmentDeals: [...(state.investmentDeals ?? []), newItem],
        },
        'THÊM MỚI',
        'Đầu tư',
        `Mở thương vụ "${newItem.name}" (${getAssetTypeDisplayName(newItem.assetType)}, vốn ${fmtTr(newItem.capital)}, bắt đầu T${newItem.startMonth}/${newItem.startYear})`
      )
    );
  };

  const updateInvestmentDeal = (updated: InvestmentDeal) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          investmentDeals: (state.investmentDeals ?? []).map((item) => (item.id === updated.id ? updated : item)),
        },
        'CẬP NHẬT',
        'Đầu tư',
        `Cập nhật thương vụ "${updated.name}" (${getAssetTypeDisplayName(updated.assetType)}, vốn ${fmtTr(updated.capital)})`,
        { coalesceKey: updated.name }
      )
    );
  };

  const deleteInvestmentDeal = (id: string) => {
    const old = (state.investmentDeals ?? []).find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          investmentDeals: (state.investmentDeals ?? []).filter((item) => item.id !== id),
        },
        'XÓA',
        'Đầu tư',
        `Xóa thương vụ "${old?.name || id}"${old ? ` (${getAssetTypeDisplayName(old.assetType)}, vốn ${fmtTr(old.capital)})` : ''}`
      )
    );
  };

  const settleInvestmentDeal = (id: string, endMonth: number, endYear: number, realizedProfit: number) => {
    const old = (state.investmentDeals ?? []).find((item) => item.id === id);
    const profitText = realizedProfit >= 0 ? `Lãi +${fmtTr(realizedProfit)}` : `Lỗ -${fmtTr(realizedProfit)}`;
    saveState(
      appendAuditLog(
        {
          ...state,
          investmentDeals: (state.investmentDeals ?? []).map((item) => {
            if (item.id === id) {
              return {
                ...item,
                status: 'settled',
                endMonth,
                endYear,
                realizedProfit,
              };
            }
            return item;
          }),
        },
        'TẤT TOÁN',
        'Đầu tư',
        `Tất toán thương vụ "${old?.name || id}" kỳ T${endMonth}/${endYear} (${profitText})`
      )
    );
  };

  const withdrawInvestmentDeal = (id: string, amount: number, realizedProfit: number, month: number, year: number) => {
    const old = (state.investmentDeals ?? []).find((item) => item.id === id);
    const profitText = realizedProfit >= 0 ? `Lãi +${fmtTr(realizedProfit)}` : `Lỗ -${fmtTr(realizedProfit)}`;
    saveState(
      appendAuditLog(
        {
          ...state,
          investmentDeals: (state.investmentDeals ?? []).map((item) => {
            if (item.id === id) {
              const newWithdrawal = {
                id: `wd_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
                amount,
                realizedProfit,
                month,
                year,
                createdBy: getCurrentActorName(),
                createdAt: new Date().toISOString(),
              };
              return {
                ...item,
                withdrawals: [...(item.withdrawals || []), newWithdrawal]
              };
            }
            return item;
          }),
        },
        'RÚT VỐN',
        'Đầu tư',
        `Rút một phần ${fmtTr(amount)} từ thương vụ "${old?.name || id}" kỳ T${month}/${year} (${profitText})`
      )
    );
  };

  // Savings Deposit Actions
  const addSavingsDeposit = (item: Omit<SavingsDeposit, 'id'>) => {
    const newItem: SavingsDeposit = {
      ...item,
      id: `saving_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };
    saveState(
      appendAuditLog(
        {
          ...state,
          savingsDeposits: [...(state.savingsDeposits ?? []), newItem],
        },
        'THÊM MỚI',
        'Sổ tiết kiệm',
        `Mở sổ "${newItem.name}" (${fmtTr(newItem.principal)}, kỳ hạn ${newItem.termMonths}T, LS ${newItem.interestRateAnnual}%/năm, từ T${newItem.startMonth}/${newItem.startYear})`
      )
    );
  };

  const updateSavingsDeposit = (updated: SavingsDeposit) => {
    saveState(
      appendAuditLog(
        {
          ...state,
          savingsDeposits: (state.savingsDeposits ?? []).map((item) => (item.id === updated.id ? updated : item)),
        },
        'CẬP NHẬT',
        'Sổ tiết kiệm',
        `Cập nhật sổ "${updated.name}" (${fmtTr(updated.principal)}, LS ${updated.interestRateAnnual}%/năm)`,
        { coalesceKey: updated.name }
      )
    );
  };

  const deleteSavingsDeposit = (id: string) => {
    const old = (state.savingsDeposits ?? []).find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          savingsDeposits: (state.savingsDeposits ?? []).filter((item) => item.id !== id),
        },
        'XÓA',
        'Sổ tiết kiệm',
        `Xóa sổ "${old?.name || id}"${old ? ` (${fmtTr(old.principal)})` : ''}`
      )
    );
  };

  const settleSavingsDepositEarly = (id: string, settledMonth: number, settledYear: number, realizedInterest: number) => {
    const old = (state.savingsDeposits ?? []).find((item) => item.id === id);
    saveState(
      appendAuditLog(
        {
          ...state,
          savingsDeposits: (state.savingsDeposits ?? []).map((item) => {
            if (item.id === id) {
              return {
                ...item,
                status: 'settled_early',
                settledMonth,
                settledYear,
                realizedInterest,
              };
            }
            return item;
          }),
        },
        'TẤT TOÁN',
        'Sổ tiết kiệm',
        `Tất toán trước hạn sổ "${old?.name || id}" kỳ T${settledMonth}/${settledYear} (Lãi thực nhận +${fmtTr(realizedInterest)})`
      )
    );
  };

  const resetToDefault = () => {
    saveState(EMPTY_APP_STATE);
  };

  const resetBudgetToDefault = () => {
    saveState({
      ...state,
      budgetSchedule: EMPTY_APP_STATE.budgetSchedule,
    });
  };

  const resetIncomeToDefault = () => {
    saveState({
      ...state,
      incomeSchedule: EMPTY_APP_STATE.incomeSchedule,
      incomeCategories: EMPTY_APP_STATE.incomeCategories,
    });
  };

  const resetAssumptionsToDefault = () => {
    saveState({
      ...state,
      assumptions: INITIAL_APP_STATE.assumptions,
    });
  };

  const resetPortfolioToDefault = () => {
    saveState({
      ...state,
      assets: EMPTY_APP_STATE.assets,
      investmentDeals: EMPTY_APP_STATE.investmentDeals,
      savingsDeposits: [],
      fundTransfers: [],
    });
  };

  // Projection Adjustment Actions
  const addProjectionAdjustment = (item: Omit<ProjectionAdjustmentRecord, 'id'>) => {
    const newItem: ProjectionAdjustmentRecord = {
      ...item,
      id: `adj_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    };
    saveState({
      ...state,
      projectionAdjustments: [...(state.projectionAdjustments ?? []), newItem],
    });
  };

  const updateProjectionAdjustment = (updated: ProjectionAdjustmentRecord) => {
    saveState({
      ...state,
      projectionAdjustments: (state.projectionAdjustments ?? []).map((item) => (item.id === updated.id ? updated : item)),
    });
  };

  const deleteProjectionAdjustment = (id: string) => {
    saveState({
      ...state,
      projectionAdjustments: (state.projectionAdjustments ?? []).filter((item) => item.id !== id),
    });
  };

  // Safe import JSON helper with strict schema checks
  const importState = (imported: unknown): { success: boolean; error?: string } => {
    try {
      const migrated = migrateState(imported, INITIAL_APP_STATE);
      const validation = validateAppState(migrated);
      if (validation.success) {
        saveState(migrated);
        return { success: true };
      }
      return { success: false, error: validation.error || 'Định dạng dữ liệu JSON không đúng chuẩn AppState.' };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Lỗi đọc tệp dữ liệu nhập khẩu.' };
    }
  };

  return {
    state,
    lastSaved,
    selectedPeriodKey,
    setSelectedPeriodKey,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    updateProfile,
    updateAssumptions,
    updateAssets,
    addIncomeItem,
    updateIncomeItem,
    deleteIncomeItem,
    addBudgetScheduleItem,
    updateBudgetScheduleItem,
    deleteBudgetScheduleItem,
    addExpenseScheduleItem,
    updateExpenseScheduleItem,
    deleteExpenseScheduleItem,
    addLifeEvent,
    updateLifeEvent,
    deleteLifeEvent,
    addInvestmentDeal,
    updateInvestmentDeal,
    deleteInvestmentDeal,
    settleInvestmentDeal,
    withdrawInvestmentDeal,
    addSavingsDeposit,
    updateSavingsDeposit,
    deleteSavingsDeposit,
    settleSavingsDepositEarly,
    
    addSinkingFund: (item: Omit<import('../types/finance').SinkingFund, 'id'>) => {
      const nowIso = new Date().toISOString();
      const actor = getCurrentActorName();
      const newFund: SinkingFund = {
        ...item,
        createdBy: item.createdBy || actor,
        createdAt: item.createdAt || nowIso,
        id: `sf_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      };
      saveState(
        appendAuditLog(
          {
            ...state,
            sinkingFunds: [...(state.sinkingFunds ?? []), newFund],
          },
          'THÊM MỚI',
          'Quỹ tích lũy',
          `Tạo Quỹ "${newFund.name}" (${getAssetTypeDisplayName(newFund.targetAssetType)}, vốn đầu ${fmtTr(newFund.initialDeposit)}, định kỳ ${fmtTr(newFund.monthlyContribution)}/tháng, từ ${getFundingSourceDisplayName(newFund.sourceOfFund)}, T${newFund.startMonth}/${newFund.startYear})`
        )
      );
    },
    updateSinkingFund: (updated: import('../types/finance').SinkingFund, options?: { skipLog?: boolean }) => {
      const nowIso = new Date().toISOString();
      const actor = getCurrentActorName();
      const old = (state.sinkingFunds ?? []).find(item => item.id === updated.id);
      const enrichedFund: SinkingFund = {
        ...updated,
        createdBy: updated.createdBy || old?.createdBy,
        createdAt: updated.createdAt || old?.createdAt,
        updatedBy: actor,
        updatedAt: nowIso,
      };
      const nextState: AppState = {
        ...state,
        sinkingFunds: (state.sinkingFunds ?? []).map(item => item.id === updated.id ? enrichedFund : item),
      };
      if (options?.skipLog) {
        saveState(nextState);
        return;
      }
      saveState(
        appendAuditLog(
          nextState,
          'CẬP NHẬT',
          'Quỹ tích lũy',
          `Cập nhật Quỹ "${enrichedFund.name}" (vốn đầu ${fmtTr(enrichedFund.initialDeposit)}, định kỳ ${fmtTr(enrichedFund.monthlyContribution)}/tháng)`,
          { coalesceKey: enrichedFund.name }
        )
      );
    },

    deleteSinkingFund: (id: string) => {
      const old = (state.sinkingFunds ?? []).find(item => item.id === id);
      saveState(
        appendAuditLog(
          {
            ...state,
            sinkingFunds: (state.sinkingFunds ?? []).filter(item => item.id !== id),
          },
          'XÓA',
          'Quỹ tích lũy',
          `Xóa Quỹ "${old?.name || id}"`
        )
      );
    },
    disburseSinkingFund: (id: string, disbursedMonth: number, disbursedYear: number) => {
      const old = (state.sinkingFunds ?? []).find(item => item.id === id);
      const nowIso = new Date().toISOString();
      const actor = getCurrentActorName();
      saveState(
        appendAuditLog(
          {
            ...state,
            sinkingFunds: (state.sinkingFunds ?? []).map(item => {
              if (item.id === id) {
                return { ...item, status: 'disbursed', disbursedMonth, disbursedYear, updatedBy: actor, updatedAt: nowIso };
              }
              return item;
            }),
          },
          'TẤT TOÁN',
          'Quỹ tích lũy',
          `Tất toán toàn bộ Quỹ "${old?.name || id}" tại kỳ T${disbursedMonth}/${disbursedYear} (Hoàn tiền về ${getFundingSourceDisplayName(old?.sourceOfFund)})`
        )
      );
    },
    disburseSinkingFundWithEvent: (id: string, disbursedMonth: number, disbursedYear: number, event?: Omit<LifeEvent, 'id'>) => {
      const old = (state.sinkingFunds ?? []).find(item => item.id === id);
      const nowIso = new Date().toISOString();
      const actor = getCurrentActorName();
      let nextEvents = state.lifeEvents;
      let nextExpense = state.expenseSchedule || [];
      if (event) {
        const newItem: LifeEvent = {
          ...event,
          origin: event.origin || 'sinking_fund',
          createdBy: event.createdBy || actor,
          createdAt: event.createdAt || nowIso,
          id: `event_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        };
        nextEvents = [...nextEvents, newItem];
        nextExpense = ensureExpenseScheduleForEvent(newItem, nextExpense);
      }
      saveState(
        appendAuditLog(
          {
            ...state,
            lifeEvents: nextEvents,
            expenseSchedule: nextExpense,
            sinkingFunds: (state.sinkingFunds ?? []).map(item => {
              if (item.id === id) {
                return { ...item, status: 'disbursed', disbursedMonth, disbursedYear, updatedBy: actor, updatedAt: nowIso };
              }
              return item;
            }),
          },
          'TẤT TOÁN',
          'Quỹ tích lũy',
          `Tất toán toàn bộ Quỹ "${old?.name || id}" kỳ T${disbursedMonth}/${disbursedYear}${event ? ` → Tạo sự kiện chi tiêu "${event.name}" (-${fmtTr(event.amount)})` : ` → Hoàn tiền về ${getFundingSourceDisplayName(old?.sourceOfFund)}`}`
        )
      );
    },
    updateSinkingFundWithEvent: (updated: SinkingFund, event?: Omit<LifeEvent, 'id'>) => {
      const old = (state.sinkingFunds ?? []).find(item => item.id === updated.id);
      const nowIso = new Date().toISOString();
      const actor = getCurrentActorName();
      let nextEvents = state.lifeEvents;
      let nextExpense = state.expenseSchedule || [];
      if (event) {
        const newItem: LifeEvent = {
          ...event,
          origin: event.origin || 'sinking_fund',
          createdBy: event.createdBy || actor,
          createdAt: event.createdAt || nowIso,
          id: (event as any).id || `event_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        };
        nextEvents = [...nextEvents, newItem];
        nextExpense = ensureExpenseScheduleForEvent(newItem, nextExpense);
      }

      const oldWithdrawalsLen = old?.withdrawals?.length || 0;
      const latestWithdrawal = updated.withdrawals && updated.withdrawals.length > oldWithdrawalsLen
        ? updated.withdrawals[updated.withdrawals.length - 1]
        : undefined;

      const enrichedWithdrawals = updated.withdrawals?.map((w, i) =>
        latestWithdrawal && i === updated.withdrawals!.length - 1 && !w.createdBy
          ? { ...w, createdBy: actor, createdAt: nowIso }
          : w
      );
      const enrichedFund: SinkingFund = {
        ...updated,
        withdrawals: enrichedWithdrawals,
        updatedBy: actor,
        updatedAt: nowIso,
      };

      const desc = latestWithdrawal
        ? `Rút ${fmtTr(latestWithdrawal.amount)} từ Quỹ "${updated.name}" (Kỳ T${latestWithdrawal.month}/${latestWithdrawal.year})${event ? ` → Ghi nhận sự kiện chi tiêu "${event.name}"` : ` → Hoàn về ${getFundingSourceDisplayName(updated.sourceOfFund)}`}`
        : `Cập nhật Quỹ "${updated.name}"${event ? ` và tạo sự kiện "${event.name}"` : ''}`;

      saveState(
        appendAuditLog(
          {
            ...state,
            lifeEvents: nextEvents,
            expenseSchedule: nextExpense,
            sinkingFunds: (state.sinkingFunds ?? []).map(item => (item.id === updated.id ? enrichedFund : item)),
          },
          latestWithdrawal ? 'RÚT QUỸ' : 'CẬP NHẬT',
          'Quỹ tích lũy',
          desc
        )
      );
    },
    
    undoSinkingFundDisbursement: (fundId: string, withdrawalId: string) => {
      const fund = state.sinkingFunds?.find(f => f.id === fundId);
      if (!fund?.withdrawals) return;
      
      const withdrawal = fund.withdrawals.find(w => w.id === withdrawalId);
      if (!withdrawal) return;

      let nextEvents = state.lifeEvents;

      // Nếu khoản rút có tạo sự kiện, ta xóa sự kiện đó đi
      if (withdrawal.eventId) {
        nextEvents = nextEvents.filter(e => e.id !== withdrawal.eventId);
      }

      saveState(
        appendAuditLog(
          {
            ...state,
            lifeEvents: nextEvents,
            sinkingFunds: (state.sinkingFunds ?? []).map(item => {
              if (item.id === fundId) {
                return {
                  ...item,
                  withdrawals: item.withdrawals?.filter(w => w.id !== withdrawalId),
                  status: item.status === 'disbursed' ? 'active' : item.status
                };
              }
              return item;
            }),
          },
          'HOÀN TÁC',
          'Quỹ tích lũy',
          `Hoàn tác khoản rút ${fmtTr(withdrawal.amount)} của Quỹ "${fund.name}" (Kỳ T${withdrawal.month}/${withdrawal.year})${withdrawal.eventId ? ' và gỡ sự kiện chi tiêu đi kèm' : ''}`
        )
      );
    },

    addDebt: (item: Omit<import('../types/finance').DebtLiability, 'id'>) => {
      const newDebt = { ...item, id: `debt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` };
      saveState(
        appendAuditLog(
          {
            ...state,
            debts: [...(state.debts ?? []), newDebt],
          },
          'THÊM MỚI',
          'Quản lý Nợ',
          `Thêm khoản nợ "${newDebt.name}" (${fmtTr(newDebt.principal)}, LS ${newDebt.interestRateAnnual}%/năm, kỳ hạn ${newDebt.termMonths}T)`
        )
      );
    },
    updateDebt: (updated: import('../types/finance').DebtLiability) => {
      saveState(
        appendAuditLog(
          {
            ...state,
            debts: (state.debts ?? []).map(item => item.id === updated.id ? updated : item),
          },
          'CẬP NHẬT',
          'Quản lý Nợ',
          `Cập nhật khoản nợ "${updated.name}" (${fmtTr(updated.principal)}, LS ${updated.interestRateAnnual}%/năm)`,
          { coalesceKey: updated.name }
        )
      );
    },
    deleteDebt: (id: string) => {
      const old = (state.debts ?? []).find(item => item.id === id);
      saveState(
        appendAuditLog(
          {
            ...state,
            debts: (state.debts ?? []).filter(item => item.id !== id),
          },
          'XÓA',
          'Quản lý Nợ',
          `Xóa khoản nợ "${old?.name || id}"${old ? ` (${fmtTr(old.principal)})` : ''}`
        )
      );
    },
    settleDebt: (id: string) => {
      const old = (state.debts ?? []).find(item => item.id === id);
      saveState(
        appendAuditLog(
          {
            ...state,
            debts: (state.debts ?? []).map(item => {
              if (item.id === id) {
                return { ...item, status: 'settled' };
              }
              return item;
            }),
          },
          'TẤT TOÁN',
          'Quản lý Nợ',
          `Đánh dấu tất toán xong khoản nợ "${old?.name || id}"`
        )
      );
    },
    addIncomeCategory: (item: Omit<import('../types/finance').IncomeCategory, 'id'>) => {
      saveState({
        ...state,
        incomeCategories: [...(state.incomeCategories ?? []), { ...item, id: `inc_cat_${Date.now()}_${Math.random().toString(36).substring(2, 9)}` }],
      });
    },
    updateIncomeCategory: (updated: import('../types/finance').IncomeCategory) => {
      saveState({
        ...state,
        incomeCategories: (state.incomeCategories ?? []).map(item => item.id === updated.id ? updated : item),
      });
    },
    deleteIncomeCategory: (id: string) => {
      saveState({
        ...state,
        incomeCategories: (state.incomeCategories ?? []).filter(item => item.id !== id),
        incomeSchedule: state.incomeSchedule.map(item => 
          item.incomeType === id ? { ...item, incomeType: 'irregular_income' } : item
        ),
      });
    },

    addFundTransfer: (transfer: Omit<import('../types/finance').FundTransfer, 'id' | 'createdAt'>) => {
      const newTransfer = {
        ...transfer,
        id: `tf_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        createdAt: Date.now(),
      };
      
      const nextState = { ...state };
      nextState.fundTransfers = [...(state.fundTransfers ?? []), newTransfer];
      
      // Deduct from Source
      if (transfer.sourceType === 'investment' && transfer.sourceId) {
        nextState.investmentDeals = (nextState.investmentDeals ?? []).map(deal => 
          deal.id === transfer.sourceId ? { ...deal, capital: Math.max(0, deal.capital - transfer.amount) } : deal
        );
      } else if (transfer.sourceType === 'sinking_fund' && transfer.sourceId) {
        nextState.sinkingFunds = (nextState.sinkingFunds ?? []).map(fund => 
          fund.id === transfer.sourceId ? { ...fund, initialDeposit: Math.max(0, fund.initialDeposit - transfer.amount) } : fund
        );
      } else if (transfer.sourceType === 'life_event' && transfer.sourceId) {
        nextState.lifeEvents = (nextState.lifeEvents ?? []).map(evt => 
          evt.id === transfer.sourceId ? { ...evt, amount: Math.max(0, evt.amount - transfer.amount) } : evt
        );
      } else if (transfer.sourceType === 'savings' && transfer.sourceId) {
        nextState.savingsDeposits = (nextState.savingsDeposits ?? []).map(sav => 
          sav.id === transfer.sourceId ? { ...sav, principal: Math.max(0, sav.principal - transfer.amount) } : sav
        );
      }

      // Auto-handle destination logic if applicable
      if (transfer.destinationType === 'savings') {
        const newSavings: import('../types/finance').SavingsDeposit = {
          id: `sav_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
          name: `Nhận điều chuyển từ ${transfer.sourceType === 'cashflow' ? 'Dòng tiền' : transfer.sourceType === 'investment' ? 'Đầu tư' : 'Khác'}`,
          principal: transfer.amount,
          interestRateAnnual: state.assumptions.savingsInterestRateAnnual || 5.0,
          termMonths: 6,
          startMonth: transfer.month,
          startYear: transfer.year,
          pool: transfer.sourceType === 'savings' ? 'saving' : 'idle',
          status: 'active',
          notes: transfer.note
        };
        nextState.savingsDeposits = [...(nextState.savingsDeposits ?? []), newSavings];
      } else if (transfer.destinationType === 'investment' && transfer.destinationId) {
        nextState.investmentDeals = (nextState.investmentDeals ?? []).map(deal => {
          if (deal.id === transfer.destinationId) {
            return { ...deal, capital: deal.capital + transfer.amount };
          }
          return deal;
        });
      } else if (transfer.destinationType === 'sinking_fund' && transfer.destinationId) {
         nextState.sinkingFunds = (nextState.sinkingFunds ?? []).map(fund => {
            if (fund.id === transfer.destinationId) {
               return { ...fund, initialDeposit: fund.initialDeposit + transfer.amount };
            }
            return fund;
         });
      } else if (transfer.destinationType === 'debt' && transfer.destinationId) {
         nextState.debts = (nextState.debts ?? []).map(debt => {
             if (debt.id === transfer.destinationId) {
                 return { ...debt, principal: Math.max(0, debt.principal - transfer.amount) };
             }
             return debt;
         });
      }

      // Auto-handle source logic
      if (transfer.sourceType === 'savings' && transfer.sourceId) {
         nextState.savingsDeposits = (nextState.savingsDeposits ?? []).map(sav => {
              if (sav.id === transfer.sourceId) {
                  const newWithdrawal: import('../types/finance').WithdrawalEvent = {
                      id: `wd_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
                      month: transfer.month,
                      year: transfer.year,
                      amount: transfer.amount,
                      note: 'Điều chuyển nội bộ'
                  };
                  return { ...sav, withdrawals: [...(sav.withdrawals ?? []), newWithdrawal] };
              }
             return sav;
         });
      } else if (transfer.sourceType === 'investment' && transfer.sourceId) {
         nextState.investmentDeals = (nextState.investmentDeals ?? []).map(deal => {
              if (deal.id === transfer.sourceId) {
                  const newWithdrawal: import('../types/finance').WithdrawalEvent = {
                      id: `wd_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
                      month: transfer.month,
                      year: transfer.year,
                      amount: transfer.amount,
                      realizedProfit: 0,
                      note: 'Điều chuyển nội bộ'
                  };
                  return { ...deal, withdrawals: [...(deal.withdrawals ?? []), newWithdrawal] };
              }
             return deal;
         });
      } else if (transfer.sourceType === 'sinking_fund' && transfer.sourceId) {
         nextState.sinkingFunds = (nextState.sinkingFunds ?? []).map(fund => {
              if (fund.id === transfer.sourceId) {
                  const newWithdrawal: import('../types/finance').WithdrawalEvent = {
                      id: `wd_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
                      month: transfer.month,
                      year: transfer.year,
                      amount: transfer.amount,
                      note: 'Điều chuyển nội bộ'
                  };
                  return { ...fund, withdrawals: [...(fund.withdrawals ?? []), newWithdrawal] };
              }
             return fund;
         });
      }

      saveState(nextState);
    },
    deleteFundTransfer: (id: string) => {
      // Simplification: In a full production app, this would rollback the associated withdrawals and deposits.
      saveState({
        ...state,
        fundTransfers: (state.fundTransfers ?? []).filter(item => item.id !== id),
      });
    },

    addProjectionAdjustment,
    updateProjectionAdjustment,
    deleteProjectionAdjustment,
    resetToDefault,
    updateAppState: (newState: import('../types/finance').AppState) => { saveState(newState); },
    resetBudgetToDefault,
    resetIncomeToDefault,
    resetPortfolioToDefault,
    resetAssumptionsToDefault,
    importState,

    updateToolConfig,

    pushSystemLog: (action: string, module: string, description: string, actor?: string) => {
      setState(prev => ({
        ...prev,
        systemLogs: prependSystemLog(prev.systemLogs, {
          actor: getCurrentActorName(prev, actor),
          action,
          module,
          description,
        }),
      }));
    },

    clearSystemLogs: () => {
      setState(prev => ({
        ...prev,
        systemLogs: []
      }));
    },
    addDecisionRecord: (record: Omit<import('../types/finance').FamilyDecisionRecord, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const newRec: import('../types/finance').FamilyDecisionRecord = {
        ...record,
        id: `dec_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        createdAt: now,
        updatedAt: now,
      };
      saveState({
        ...state,
        familyDecisions: [newRec, ...(state.familyDecisions || [])],
      });
      return newRec;
    },

    updateDecisionRecord: (updated: import('../types/finance').FamilyDecisionRecord) => {
      const now = new Date().toISOString();
      saveState({
        ...state,
        familyDecisions: (state.familyDecisions || []).map(d => d.id === updated.id ? { ...updated, updatedAt: now } : d),
      });
    },

    deleteDecisionRecord: (id: string) => {
      saveState({
        ...state,
        familyDecisions: (state.familyDecisions || []).filter(d => d.id !== id),
      });
    },
    syncStatus,
    isCloudLoading,
    isOnline,
    lastPartnerSync,
    createCloudSnapshot: async (label?: string): Promise<CloudSnapshotItem | null> => {
      const activeRole = getActiveActor();
      const currentActorName = activeRole === 'wife'
        ? (state.profile?.wifeName ? `Vợ (${state.profile.wifeName})` : 'Vợ (Diệu Hồng)')
        : (state.profile?.husbandName ? `Chồng (${state.profile.husbandName})` : 'Chồng (Hoài Phước)');

      const persisted: PersistedAppState = {
        schemaVersion: CURRENT_SCHEMA_VERSION,
        updatedAt: new Date().toISOString(),
        lastUpdatedBy: currentActorName,
        data: state,
      };
      return await saveCloudSnapshot(persisted, currentActorName, label, 'manual');
    },
  };
}
export type AppStateHook = ReturnType<typeof useAppState>;

