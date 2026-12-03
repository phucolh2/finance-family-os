import React, { useState } from 'react';
import { Sidebar, SIDEBAR_MENU_GROUPS } from './Sidebar';
import {
  Menu,
  Bot,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  PieChart,
  ReceiptText,
  PiggyBank,
} from 'lucide-react';
import { AuthStatusBar } from '../auth/AuthStatusBar';
import { LoveCorner } from '../modules/LoveCorner';
import { OfflineAndSyncBanner } from './OfflineAndSyncBanner';

const CopilotChat = React.lazy(() => import('../copilot/CopilotChat').then(m => ({ default: m.CopilotChat })));

interface LayoutProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ activeTab, setActiveTab, children }) => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const allNavItems = SIDEBAR_MENU_GROUPS.flatMap(g => g.items);
  const currentNavItem = allNavItems.find(i => i.id === activeTab);
  const CurrentNavIcon = currentNavItem?.icon || LayoutDashboard;

  const mobileQuickTabs = [
    { id: 'dashboard', label: 'Tổng quan', icon: LayoutDashboard, match: ['dashboard', 'monthly_report'] },
    { id: 'budget_history', label: 'Ngân sách', icon: PieChart, match: ['budget_history', 'income'] },
    { id: 'life_stages', label: 'Chi tiêu', icon: ReceiptText, match: ['life_stages', 'event_ledger'] },
    { id: 'portfolio', label: 'Tích lũy', icon: PiggyBank, match: ['portfolio', 'savings', 'reserves'] },
  ];

  return (
    <div className="flex flex-col h-[100dvh] w-full max-w-full overflow-hidden bg-family-bg print:h-auto print:w-auto print:overflow-visible print:bg-white">
      {/* Offline Alert & Real-time Partner Sync Banner */}
      <OfflineAndSyncBanner />

      <div className="flex flex-1 flex-col md:flex-row h-full w-full overflow-hidden">
        {/* Mobile Header Bar */}
        <header
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.6rem)' }}
          className="flex md:hidden items-center justify-between px-3.5 sm:px-5 pb-2.5 bg-white/88 backdrop-blur-xl border-b border-family-accent/12 select-none shrink-0 z-40 print:hidden shadow-2xs"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => { setIsMobileOpen(true); }}
              className="p-2 rounded-xl bg-family-bgDark/80 border border-family-accent/20 hover:bg-family-bgDeep text-family-text focus:outline-none active:scale-95 transition-all cursor-pointer flex items-center justify-center shrink-0"
              aria-label="Mở menu danh mục"
              title="Mở menu danh mục"
            >
              <Menu className="w-4 h-4 text-family-accent" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-serif font-bold text-family-text truncate leading-tight">
                {currentNavItem?.name || 'Family OS'}
              </div>
              <div className="text-[10px] text-family-textLight font-medium leading-tight">
                Tổ Ấm Tài Chính
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsCopilotOpen(true)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50/90 border border-indigo-200/70 text-indigo-900 hover:bg-indigo-100/80 transition-colors cursor-pointer active:scale-95"
              title="Mở Trợ lý Gia đình"
            >
              <Bot className="w-3.5 h-3.5 text-indigo-600" />
              <span className="text-[11px] font-bold">AI</span>
            </button>
            <AuthStatusBar />
          </div>
        </header>

        {/* Desktop & Mobile Sidebar Container */}
        <div
          className={`fixed inset-y-0 left-0 z-50 md:relative md:translate-x-0 transition-transform duration-200 ease-in-out ${
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          } print:hidden`}
        >
          <Sidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onCloseMobile={isMobileOpen ? () => { setIsMobileOpen(false); } : undefined}
            isCollapsed={isSidebarCollapsed && !isMobileOpen}
          />
        </div>

        {/* Mobile Sidebar Overlay Backdrop */}
        {isMobileOpen && (
          <div
            onClick={() => { setIsMobileOpen(false); }}
            className="fixed inset-0 z-40 bg-[#2c2119]/35 backdrop-blur-sm md:hidden transition-opacity print:hidden"
          />
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden relative print:overflow-visible print:p-0 print:m-0">
          {/* Desktop Sticky Top Command Bar */}
          <div className="hidden md:block sticky top-0 z-30 bg-[#fffaf3]/85 backdrop-blur-xl border-b border-family-accent/10 px-6 lg:px-8 py-2.5 print:hidden">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(prev => !prev)}
                  className="p-1.5 rounded-xl bg-white/80 hover:bg-family-bgDark border border-family-accent/15 text-family-textMuted hover:text-family-accent transition-all cursor-pointer shadow-2xs"
                  title={isSidebarCollapsed ? 'Mở rộng thanh danh mục' : 'Thu gọn thanh danh mục'}
                >
                  {isSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
                </button>
                <div className="h-4 w-px bg-family-accent/15" />
                <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/75 border border-family-accent/12 text-xs font-semibold text-family-text truncate">
                  <CurrentNavIcon className="w-3.5 h-3.5 text-family-accent shrink-0" />
                  <span className="truncate">{currentNavItem?.name || 'Tổng quan'}</span>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  onClick={() => setIsCopilotOpen(prev => !prev)}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white hover:bg-indigo-50/80 border border-indigo-200/70 shadow-2xs hover:shadow-xs transition-all duration-200 group cursor-pointer text-indigo-950"
                  title="Hỏi Trợ lý Gia đình về tài chính và cuộc sống"
                >
                  <div className="relative">
                    <Bot className="w-4 h-4 text-indigo-600 group-hover:rotate-12 transition-transform" />
                    <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                  </div>
                  <span className="font-bold text-xs bg-gradient-to-r from-indigo-700 to-violet-700 bg-clip-text text-transparent">
                    Trợ lý Gia đình
                  </span>
                </button>
                <AuthStatusBar />
              </div>
            </div>
          </div>

          {/* Page Container */}
          <div
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 6rem)' }}
            className="max-w-6xl mx-auto px-4 pt-4 md:px-8 md:pt-6 md:pb-14 print:pb-0 print:px-0 print:pt-0 print:max-w-none"
          >
            {children}
          </div>
        </main>

        {/* Mobile Bottom Quick-Nav Bar */}
        <nav
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.35rem)' }}
          className="md:hidden fixed bottom-0 inset-x-0 z-[35] bg-white/92 backdrop-blur-xl border-t border-family-accent/15 px-2 pt-1.5 flex items-center justify-around shadow-[0_-4px_20px_rgba(44,33,25,0.06)] print:hidden select-none"
          aria-label="Điều hướng nhanh"
        >
          {mobileQuickTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.match.includes(activeTab);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 px-3 rounded-xl transition-all cursor-pointer ${
                  isActive ? 'text-family-accent font-bold' : 'text-family-textMuted hover:text-family-text font-medium'
                }`}
              >
                <span className={`p-1 rounded-lg transition-colors ${isActive ? 'bg-family-accent/12' : ''}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[10px] leading-none">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 px-3 rounded-xl text-family-textMuted hover:text-family-text font-medium transition-all cursor-pointer"
          >
            <span className="p-1 rounded-lg">
              <Menu className="w-4 h-4" />
            </span>
            <span className="text-[10px] leading-none">Danh mục</span>
          </button>
        </nav>

        <LoveCorner isHidden={isCopilotOpen} />
        <React.Suspense fallback={null}>
          <CopilotChat
            activeTab={activeTab}
            isOpen={isCopilotOpen}
            onToggleOpen={setIsCopilotOpen}
          />
        </React.Suspense>
      </div>
    </div>
  );
};
