import React, { useState, useRef, useEffect } from 'react';
import { useFrequentTabs } from '../../hooks/useFrequentTabs';
import { useAppContext } from '../../context/AppContext';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import { SEASON_METADATA } from '../../utils/seasonalTheme';
import {
  LayoutDashboard,
  BookOpenText,
  ScrollText,
  TrendingUp,
  PieChart,
  ReceiptText,
  LineChart,
  PiggyBank,
  ShieldCheck,
  ArrowLeftRight,
  CreditCard,
  Sparkles,
  Flame,
  HeartPulse,
  Baby,
  Receipt,
  BadgeCheck,
  Landmark,
  BookOpen,
  Settings,
  CarFront,
  Palmtree,
  X,
  Home,
  FileSpreadsheet,
  Compass,
  Search,
  ChevronDown,
} from 'lucide-react';

export interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onCloseMobile?: () => void;
  isCollapsed?: boolean;
}

const stripDiacritics = (str: string) =>
  str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

export const SIDEBAR_MENU_GROUPS = [
  {
    title: 'Tổng quan',
    items: [
      { id: 'dashboard', name: 'Tổng quan tài chính gia đình', icon: LayoutDashboard, color: 'text-indigo-600', bg: 'bg-indigo-500/12' },
      { id: 'monthly_report', name: 'Báo cáo Hàng tháng', icon: FileSpreadsheet, color: 'text-emerald-600', bg: 'bg-emerald-500/12' },
      { id: 'cashflow', name: 'Bức tranh Tài chính (RDPD)', icon: BookOpenText, color: 'text-violet-600', bg: 'bg-violet-500/12' },
      { id: 'event_ledger', name: 'Nhật ký sự kiện (Ledger)', icon: ScrollText, color: 'text-sky-600', bg: 'bg-sky-500/12' },
    ],
  },
  {
    title: 'Lịch trình & Giai đoạn',
    items: [
      { id: 'income', name: 'Kế hoạch Thu nhập', icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-500/12' },
      { id: 'budget_history', name: 'Phân Bổ Ngân Sách', icon: PieChart, color: 'text-cyan-600', bg: 'bg-cyan-500/12' },
      { id: 'life_stages', name: 'Quản lý chi tiêu', icon: ReceiptText, color: 'text-amber-600', bg: 'bg-amber-500/12' },
      { id: 'portfolio', name: 'Danh mục đầu tư', icon: LineChart, color: 'text-blue-600', bg: 'bg-blue-500/12' },
      { id: 'savings', name: 'Tiết kiệm', icon: PiggyBank, color: 'text-green-600', bg: 'bg-green-500/12' },
      { id: 'reserves', name: 'Quỹ Dự phòng', icon: ShieldCheck, color: 'text-teal-600', bg: 'bg-teal-500/12' },
      { id: 'fund_transfers', name: 'Điều chuyển dòng tiền', icon: ArrowLeftRight, color: 'text-orange-600', bg: 'bg-orange-500/12' },
      { id: 'debt_management', name: 'Quản lý Công nợ', icon: CreditCard, color: 'text-rose-600', bg: 'bg-rose-500/12' },
    ],
  },
  {
    title: 'Công cụ hữu ích',
    items: [
      { id: 'year_in_review', name: 'Financial Wrapped', icon: Sparkles, color: 'text-fuchsia-600', bg: 'bg-fuchsia-500/12' },
      { id: 'lifestyle_assets', name: 'Tiêu sản & Tiện nghi', icon: CarFront, color: 'text-indigo-600', bg: 'bg-indigo-500/12' },
      { id: 'fire_center', name: 'FIRE Center', icon: Flame, color: 'text-red-600', bg: 'bg-red-500/12' },
      { id: 'health_rest', name: 'Dự phòng Y tế & Hậu sự', icon: HeartPulse, color: 'text-pink-600', bg: 'bg-pink-500/12' },
      { id: 'child_estimator', name: 'Công cụ tính phí Nuôi con', icon: Baby, color: 'text-yellow-600', bg: 'bg-yellow-500/12' },
      { id: 'tax_calculator', name: 'Tối ưu Thuế TNCN', icon: Receipt, color: 'text-lime-600', bg: 'bg-lime-500/12' },
      { id: 'insurance_manager', name: 'Sổ Quản lý Bảo hiểm', icon: BadgeCheck, color: 'text-slate-600', bg: 'bg-slate-500/12' },
      { id: 'loan_simulator', name: 'Mô phỏng Vay vốn', icon: Landmark, color: 'text-stone-600', bg: 'bg-stone-500/12' },
      { id: 'vacation_planner', name: 'Chuyến Đi Hạnh Phúc', icon: Palmtree, color: 'text-emerald-600', bg: 'bg-emerald-500/12' },
    ],
  },
  {
    title: 'Nhà Mình',
    items: [
      { id: 'family_hub', name: '🏠 Nhà Mình', icon: Home, color: 'text-family-accent', bg: 'bg-family-accent/15' },
      { id: 'decision_intelligence', name: '🧭 La Bàn Đồng Thuận', icon: Compass, color: 'text-amber-600', bg: 'bg-amber-500/15' },
    ],
  },
  {
    title: 'Dự phòng & Tri thức',
    items: [
      { id: 'knowledge_center', name: 'Knowledge Center', icon: BookOpen, color: 'text-family-accent', bg: 'bg-family-accent/15' },
      { id: 'settings', name: 'Cài đặt & Đồng bộ', icon: Settings, color: 'text-stone-500', bg: 'bg-stone-500/12' },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  onCloseMobile,
  isCollapsed = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { activeSeason } = useSeasonalTheme();
  const seasonMeta = activeSeason ? SEASON_METADATA[activeSeason] : null;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        if (!isCollapsed && searchInputRef.current) {
          e.preventDefault();
          searchInputRef.current.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCollapsed]);

  let pendingDiscussionCount = 0;
  try {
    const context = useAppContext();
    if (context?.state?.familyDecisions) {
      pendingDiscussionCount = context.state.familyDecisions.filter(
        (d) => d.status === 'initiated' || d.status === 'discussing'
      ).length;
    }
  } catch {
    // Outside context in unit tests
  }

  const frequencies = useFrequentTabs(activeTab);

  const topTabs = Object.entries(frequencies)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(entry => entry[0]);

  const allItems = SIDEBAR_MENU_GROUPS.flatMap(g => g.items);

  const baseDisplayGroups = topTabs.length > 0 ? [
    {
      title: '⭐ Gợi Ý Cho Bạn',
      items: topTabs.map(id => allItems.find(item => item.id === id)).filter(Boolean) as typeof allItems,
    },
    ...SIDEBAR_MENU_GROUPS
  ] : SIDEBAR_MENU_GROUPS;

  const normalizedQuery = stripDiacritics(searchQuery.trim());
  const displayGroups = normalizedQuery
    ? SIDEBAR_MENU_GROUPS.map(g => ({
        ...g,
        items: g.items.filter(item => stripDiacritics(item.name).includes(normalizedQuery)),
      })).filter(g => g.items.length > 0)
    : baseDisplayGroups;

  const handleItemClick = (id: string) => {
    setActiveTab(id);
    if (onCloseMobile) {
      onCloseMobile();
    }
  };

  const toggleGroup = (title: string) => {
    setCollapsedGroups(prev => ({ ...prev, [title]: !prev[title] }));
  };

  return (
    <aside
      className={`${
        isCollapsed ? 'w-[76px]' : 'w-[272px]'
      } bg-gradient-to-b from-[#fff3e2] via-[#fff6ea] to-[#fff9f1] border-r border-family-accent/12 flex flex-col h-full overflow-y-auto overflow-x-hidden shrink-0 select-none transition-[width] duration-200 shadow-2xs`}
    >
      {/* Brand Couple Header */}
      <div
        style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1.1rem)' }}
        className={`relative ${isCollapsed ? 'px-3' : 'px-5'} pb-4 border-b border-family-accent/10 flex items-center justify-between overflow-hidden shrink-0`}
      >
        <div className="absolute inset-0 opacity-22 pointer-events-none">
          <img src="/images/family_love.jpg" alt="" className="w-full h-full object-cover object-[center_30%]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#fff3e2] via-[#fff3e2]/85 to-[#fff3e2]/40" />
        </div>

        <div className={`relative z-10 flex items-center ${isCollapsed ? 'justify-center w-full' : 'gap-3'}`}>
          <div className="holo-family-ring p-[2px] rounded-2xl shrink-0 shadow-sm hover:scale-105 transition-transform duration-200">
            <div className="w-10 h-10 rounded-[14px] overflow-hidden bg-white">
              <img src="/images/couple_avatar.jpg" alt="Family Avatar" className="w-full h-full object-cover" />
            </div>
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <h2 className="text-lg font-serif font-bold text-family-text leading-tight tracking-tight">
                Family OS
              </h2>
              <p className="text-[10px] font-semibold text-family-textLight uppercase tracking-wider mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>Tổ Ấm · 2027</span>
                {seasonMeta && (
                  <span className={`normal-case tracking-normal px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${seasonMeta.badgeClassName}`}>
                    {seasonMeta.emoji} {seasonMeta.shortLabel}
                  </span>
                )}
              </p>
            </div>
          )}
        </div>

        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="relative z-10 md:hidden p-1.5 rounded-xl hover:bg-family-bgDeep text-family-textMuted bg-white/70 backdrop-blur-sm border border-family-accent/15 cursor-pointer"
            aria-label="Đóng menu"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Filter Input */}
      {!isCollapsed && (
        <div className="px-3.5 pt-3.5 pb-1 shrink-0">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-family-textLight absolute left-3 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh mục... (Ctrl+K)"
              className="w-full rounded-xl bg-white/80 border border-family-accent/15 pl-8 pr-7 py-1.5 text-xs text-family-text placeholder-family-textLight/70 focus:outline-none focus:bg-white focus:border-family-accent/45 focus:ring-2 focus:ring-family-accent/15 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 p-0.5 rounded-md text-family-textLight hover:text-family-text cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="flex-1 px-3 py-3 space-y-4">
        {displayGroups.length === 0 && (
          <div className="text-center py-6 px-3 text-xs text-family-textMuted italic">
            Không tìm thấy danh mục phù hợp.
          </div>
        )}

        {displayGroups.map((group, index) => {
          const isGroupClosed = !normalizedQuery && !!collapsedGroups[group.title];
          return (
            <div key={group.title} className="space-y-0.5">
              {index > 0 && (
                <div className="h-px bg-gradient-to-r from-transparent via-family-accent/12 to-transparent mb-3" />
              )}

              {!isCollapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.title)}
                  className="w-full flex items-center justify-between text-[10px] font-bold text-family-textLight hover:text-family-text uppercase tracking-wider px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                >
                  <span>{group.title}</span>
                  {!normalizedQuery && (
                    <ChevronDown className={`w-3 h-3 opacity-60 transition-transform duration-200 ${isGroupClosed ? '-rotate-90' : ''}`} />
                  )}
                </button>
              )}

              {!isGroupClosed && group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { handleItemClick(item.id); }}
                    title={isCollapsed ? item.name : undefined}
                    className={`group w-full flex items-center ${
                      isCollapsed ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-2.5 py-2'
                    } text-xs font-semibold rounded-xl transition-all duration-150 cursor-pointer relative ${
                      isActive
                        ? 'bg-family-accent text-white shadow-sm shadow-family-accent/25'
                        : 'text-family-text hover:bg-white/75 hover:text-family-accentDark'
                    }`}
                  >
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition duration-150 ${
                      isActive ? 'bg-white/20' : `${item.bg} group-hover:scale-105`
                    }`}>
                      <Icon className={`w-3.5 h-3.5 transition-transform duration-150 ${isActive ? 'text-white' : `${item.color} group-hover:scale-110`}`} />
                    </span>
                    {!isCollapsed && (
                      <span className="flex-1 text-left truncate">{item.name}</span>
                    )}
                    {item.id === 'decision_intelligence' && pendingDiscussionCount > 0 && (
                      <span className={`${
                        isCollapsed ? 'absolute top-1 right-1 px-1 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'
                      } font-bold rounded-full bg-amber-500 text-white shadow-2xs shrink-0 animate-pulse`}>
                        {pendingDiscussionCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Footer Badge */}
      <div className="p-3 border-t border-family-accent/10 mt-auto shrink-0">
        <div className="group flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-gradient-to-r from-rose-50/60 via-white/85 to-indigo-50/60 border border-family-accent/15 shadow-2xs text-[10px] text-family-textLight font-medium">
          <Sparkles className="w-3.5 h-3.5 text-family-accent shrink-0 group-hover:rotate-12 group-hover:scale-110 transition-transform duration-200" />
          {!isCollapsed && (
            <span>Family OS <span className="font-bold text-family-accent">Twin 2027</span></span>
          )}
        </div>
      </div>
    </aside>
  );
};
