import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import { Cloud, CloudOff, LogIn, LogOut, User } from 'lucide-react';
import { formatCompactSyncDateTime, formatExactVietnameseDateTime } from '../../utils/activityLog';

export const AuthStatusBar: React.FC = () => {
  const { user, loading, isFirebaseEnabled, signInWithGoogle, logout } = useAuth();
  const appContext = useAppContext();

  if (!isFirebaseEnabled) return null;

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-family-textMuted px-3 py-1.5 bg-white/75 border border-family-accent/12 rounded-full">
        <div className="w-3 h-3 border-2 border-family-accent/40 border-t-family-accent rounded-full animate-spin" />
        <span className="hidden sm:inline">Đang kiểm tra...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <button
        onClick={signInWithGoogle}
        className="flex items-center gap-1.5 text-xs bg-white/85 hover:bg-family-bgDark border border-family-accent/20 rounded-full px-3 py-1.5 transition-colors cursor-pointer group shadow-2xs"
        title="Đăng nhập để đồng bộ dữ liệu lên Cloud"
      >
        <CloudOff className="w-3.5 h-3.5 text-amber-500" />
        <span className="text-family-textMuted group-hover:text-family-text hidden sm:inline">Offline</span>
        <span className="text-family-accent font-bold flex items-center gap-1">
          <LogIn className="w-3 h-3" />
          Đăng nhập
        </span>
      </button>
    );
  }

  const lastSyncIso = appContext.lastPartnerSync?.at || appContext.lastSaved;
  const compactSyncTime = formatCompactSyncDateTime(lastSyncIso);
  const fullSyncTime = formatExactVietnameseDateTime(lastSyncIso);
  const lastSyncBy = appContext.lastPartnerSync?.by;
  const syncTitle = fullSyncTime
    ? `Đồng bộ gần nhất: ${fullSyncTime}${lastSyncBy ? ` (${lastSyncBy})` : ''}`
    : 'Trạng thái đồng bộ Cloud';

  const getSyncStatusUI = () => {
    switch (appContext.syncStatus) {
      case 'syncing':
        return (
          <>
            <div className="w-3 h-3 border-2 border-amber-500/35 border-t-amber-500 rounded-full animate-spin shrink-0" />
            <span className="text-amber-600 font-bold hidden sm:inline">Đang lưu</span>
          </>
        );
      case 'error':
        return (
          <>
            <CloudOff className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span className="text-red-600 font-bold hidden sm:inline">Lỗi mạng</span>
          </>
        );
      case 'synced':
      default:
        return (
          <>
            <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="text-emerald-700 font-bold hidden sm:inline">Cloud</span>
            {compactSyncTime && (
              <span className="hidden md:inline font-mono text-[9.5px] font-semibold text-emerald-800/80 tabular-nums normal-case">
                {fullSyncTime}
              </span>
            )}
            {compactSyncTime && (
              <span className="inline md:hidden font-mono text-[9px] font-semibold text-emerald-800/80 tabular-nums normal-case">
                {compactSyncTime}
              </span>
            )}
          </>
        );
    }
  };

  return (
    <div
      className="flex items-center gap-1.5 sm:gap-2 text-[10px] uppercase tracking-wide bg-white/85 backdrop-blur-md border border-family-accent/15 rounded-full px-2 sm:px-3 py-1 shadow-2xs hover:border-family-accent/30 transition"
      title={syncTitle}
    >
      <div className="flex items-center gap-1.5">
        {getSyncStatusUI()}
      </div>
      <div className="flex items-center gap-1.5 text-family-text border-l border-family-accent/15 pl-1.5 sm:pl-2">
        {user.photoURL ? (
          <img src={user.photoURL} alt="" className="w-4 h-4 rounded-full ring-1 ring-family-accent/25 shrink-0" />
        ) : (
          <User className="w-3.5 h-3.5 text-family-textMuted shrink-0" />
        )}
        <span className="max-w-[90px] truncate capitalize font-semibold hidden sm:inline">{user.displayName || user.email}</span>
      </div>
      <button
        onClick={logout}
        className="text-family-textLight hover:text-red-500 transition-colors cursor-pointer ml-0.5 p-0.5"
        title="Đăng xuất"
      >
        <LogOut className="w-3 h-3" />
      </button>
    </div>
  );
};
