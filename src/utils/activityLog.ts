import { FUNDING_SOURCES, type FundingSourceId } from '../constants/fundingSources';
import { getActiveActor } from '../config/familyMembers';
import type { FamilyProfile, LifeEventOrigin, SystemActivityLog } from '../types/finance';

export const MAX_SYSTEM_LOGS = 500;

type DateLikeInput =
  | string
  | number
  | Date
  | { seconds?: number; nanoseconds?: number; toDate?: () => Date }
  | null
  | undefined;

function parseDateInput(input: DateLikeInput): Date | null {
  if (input === undefined || input === null || input === '') return null;
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'object') {
    if (typeof input.toDate === 'function') {
      const converted = input.toDate();
      return isNaN(converted.getTime()) ? null : converted;
    }
    if (typeof input.seconds === 'number' && Number.isFinite(input.seconds)) {
      const ms = input.seconds * 1000 + Math.floor((input.nanoseconds ?? 0) / 1e6);
      const converted = new Date(ms);
      return isNaN(converted.getTime()) ? null : converted;
    }
    return null;
  }
  const d = new Date(input);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Formats an ISO string, Firestore Timestamp, or timestamp into exact Vietnamese date/time: HH:mm:ss • DD/MM/YYYY.
 */
export function formatExactVietnameseDateTime(input?: DateLikeInput): string {
  if (input === undefined || input === null || input === '') return '';
  try {
    const d = parseDateInput(input);
    if (!d) return typeof input === 'string' || typeof input === 'number' ? String(input) : '';
    const pad = (n: number) => String(n).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const date = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    return `${time} • ${date}`;
  } catch {
    return typeof input === 'string' || typeof input === 'number' ? String(input) : '';
  }
}

/**
 * Formats a compact time+date pill for tight header spaces: HH:mm · DD/MM.
 */
export function formatCompactSyncDateTime(input?: DateLikeInput): string {
  if (input === undefined || input === null || input === '') return '';
  try {
    const d = parseDateInput(input);
    if (!d) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  } catch {
    return '';
  }
}

/**
 * Resolves the formatted actor label ("👨‍💼 Chồng (Hoài Phước)" / "👩‍💼 Vợ (Diệu Hồng)").
 */
export function resolveActorLabel(
  profile?: Pick<FamilyProfile, 'husbandName' | 'wifeName'>,
  userId?: string | null,
  toolConfigs?: Record<string, any>,
  explicitActor?: string
): string {
  if (explicitActor && explicitActor !== '👨‍👩‍👧 Gia đình') {
    return explicitActor;
  }

  let storedActor: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') {
      storedActor = localStorage.getItem('family_active_actor');
    }
  } catch {
    storedActor = null;
  }

  const loveMapping = (toolConfigs?.loveCorner?.accountMapping as Record<string, string>) || {};
  const roleFromMapping = userId ? loveMapping[userId] : undefined;
  const resolvedRole = storedActor === 'wife' || storedActor === 'husband'
    ? storedActor
    : roleFromMapping || getActiveActor();

  if (resolvedRole === 'wife') {
    return `👩‍💼 Vợ (${profile?.wifeName || 'Diệu Hồng'})`;
  }
  return `👨‍💼 Chồng (${profile?.husbandName || 'Hoài Phước'})`;
}

/**
 * Appends a structured activity log entry immutably to a logs array (capped at MAX_SYSTEM_LOGS).
 */
export function prependSystemLog(
  logs: SystemActivityLog[] | undefined,
  entry: Omit<SystemActivityLog, 'id' | 'timestamp'> & { timestamp?: string }
): SystemActivityLog[] {
  const newLog: SystemActivityLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
    timestamp: entry.timestamp || new Date().toISOString(),
    actor: entry.actor,
    action: entry.action,
    module: entry.module,
    description: entry.description,
  };
  return [newLog, ...(logs || [])].slice(0, MAX_SYSTEM_LOGS);
}

export type AuditBadgeIconType =
  | 'add'
  | 'update'
  | 'delete'
  | 'transfer'
  | 'withdraw'
  | 'settle'
  | 'undo'
  | 'ai'
  | 'heart';

export interface AuditBadgeMeta {
  label: string;
  iconType: AuditBadgeIconType;
  badgeClass: string;
}

const ACTION_BADGE_MAP: Record<string, AuditBadgeMeta> = {
  'THÊM MỚI': {
    label: 'Thêm mới',
    iconType: 'add',
    badgeClass: 'text-emerald-700 bg-emerald-50 border border-emerald-200',
  },
  'TẠO': {
    label: 'Tạo mới',
    iconType: 'add',
    badgeClass: 'text-emerald-700 bg-emerald-50 border border-emerald-200',
  },
  'CẬP NHẬT': {
    label: 'Cập nhật',
    iconType: 'update',
    badgeClass: 'text-amber-700 bg-amber-50 border border-amber-200',
  },
  'CẬP_NHẬT': {
    label: 'Cập nhật',
    iconType: 'update',
    badgeClass: 'text-amber-700 bg-amber-50 border border-amber-200',
  },
  'XÓA': {
    label: 'Đã xóa',
    iconType: 'delete',
    badgeClass: 'text-rose-700 bg-rose-50 border border-rose-200',
  },
  'ĐIỀU CHUYỂN': {
    label: 'Chuyển tiền',
    iconType: 'transfer',
    badgeClass: 'text-indigo-700 bg-indigo-50 border border-indigo-200',
  },
  'RÚT QUỸ': {
    label: 'Rút quỹ',
    iconType: 'withdraw',
    badgeClass: 'text-orange-700 bg-orange-50 border border-orange-200',
  },
  'RÚT VỐN': {
    label: 'Rút vốn',
    iconType: 'withdraw',
    badgeClass: 'text-orange-700 bg-orange-50 border border-orange-200',
  },
  'TẤT TOÁN': {
    label: 'Tất toán',
    iconType: 'settle',
    badgeClass: 'text-teal-700 bg-teal-50 border border-teal-200',
  },
  'CHỐT': {
    label: 'Chốt đồng thuận',
    iconType: 'settle',
    badgeClass: 'text-teal-700 bg-teal-50 border border-teal-200',
  },
  'HOÀN TÁC': {
    label: 'Hoàn tác',
    iconType: 'undo',
    badgeClass: 'text-slate-700 bg-slate-100 border border-slate-300',
  },
  'PHÂN_TÍCH': {
    label: 'Phân tích AI',
    iconType: 'ai',
    badgeClass: 'text-violet-700 bg-violet-50 border border-violet-200',
  },
  'GẮN KẾT': {
    label: 'Gắn kết',
    iconType: 'heart',
    badgeClass: 'text-pink-700 bg-pink-50 border border-pink-200',
  },
};

export function getActionBadgeMeta(action: string): AuditBadgeMeta {
  const key = (action || '').trim();
  const mapped = ACTION_BADGE_MAP[key];
  if (mapped) return mapped;
  return {
    label: key.replace(/_/g, ' ') || 'Hoạt động',
    iconType: 'heart',
    badgeClass: 'text-slate-700 bg-slate-50 border border-slate-200',
  };
}

export function getAssetTypeDisplayName(assetType?: string): string {
  switch (assetType) {
    case 'stocks': return 'Chứng Khoán';
    case 'real_estate': return 'Bất Động Sản';
    case 'gold': return 'Vàng';
    case 'fx_reserve_usd': return 'Dự trữ USD';
    case 'crypto': return 'Crypto';
    case 'other': return 'Khác';
    default: return assetType || 'Khác';
  }
}

export function getFundingSourceDisplayName(source?: string): string {
  if (!source) return 'Chưa xác định';
  if (source in FUNDING_SOURCES) {
    return FUNDING_SOURCES[source as FundingSourceId].label;
  }
  switch (source) {
    case 'idle': return 'Tiền nhàn rỗi (Chưa phân bổ)';
    case 'cashflow': return 'Dòng tiền hàng tháng';
    case 'debt': return 'Vay nợ';
    case 'external': return 'Nguồn tài trợ bên ngoài';
    default:
      if (source.startsWith('expense_surplus_')) {
        return `Quỹ sinh hoạt dư (${source.replace('expense_surplus_', '')})`;
      }
      return source;
  }
}

export function getLifeEventOriginLabel(origin?: LifeEventOrigin, note?: string): string | undefined {
  switch (origin) {
    case 'manual': return 'Tạo trực tiếp';
    case 'sinking_fund': return 'Từ rút Quỹ tích lũy';
    case 'reconciliation': return 'Từ Bảng đối chiếu';
    case 'bank_import': return 'Từ Sao kê ngân hàng';
    case 'ai_advisor': return 'Từ Trợ lý AI';
    case 'transfer': return 'Từ Điều chuyển';
    default:
      if (note?.includes('Bảng đối chiếu')) return 'Từ Bảng đối chiếu';
      if (note?.includes('Sao kê')) return 'Từ Sao kê ngân hàng';
      if (note?.includes('Trợ lý AI') || note?.includes('AI')) return 'Từ Trợ lý AI';
      return undefined;
  }
}
