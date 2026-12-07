import React, { useState, useEffect } from 'react';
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
  Camera,
} from 'lucide-react';
import { AuthStatusBar } from '../auth/AuthStatusBar';
import { LoveCorner } from '../modules/LoveCorner';
import { QuickNoteHeaderButton } from '../modules/QuickNoteDrawer';
import { QuickCalculatorHeaderButton } from '../modules/QuickCalculatorDrawer';
import { SeasonalEffectsOverlay } from '../effects/SeasonalEffectsOverlay';
import { SeasonSelectorButton } from '../effects/SeasonSelectorButton';
import { OfflineAndSyncBanner } from './OfflineAndSyncBanner';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { ShareScreenshotProvider, useShareModal } from '../../context/ShareContext';

const CopilotChat = React.lazy(() => import('../copilot/CopilotChat').then(m => ({ default: m.CopilotChat })));
const ShareScreenshotModal = React.lazy(() => import('../share/ShareScreenshotModal').then(m => ({ default: m.ShareScreenshotModal })));

interface LayoutProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  children: React.ReactNode;
}

const LayoutContent: React.FC<LayoutProps> = ({ activeTab, setActiveTab, children }) => {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const { isRendered: isBackdropRendered, isClosing: isBackdropClosing } = useAnimatedPresence(isMobileOpen, 180);
  const {
    isOpen: isShareOpen,
    sessionId: shareSessionId,
    options: shareOptions,
    openShareModal,
    closeShareModal,
  } = useShareModal();

  useEffect(() => {
    if (!isMobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isMobileOpen]);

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
      <OfflineAndSyncBanner />

      <div className="flex flex-1 flex-row h-full w-full overflow-hidden">
        {/* Desktop & Mobile Sidebar Drawer */}
        <div
          className={`fixed inset-y-0 left-0 z-50 md:relative md:translate-x-0 transition-transform duration-200 ease-out ${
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

        {/* Mobile Drawer Backdrop */}
        {isBackdropRendered && (
          <div
            onClick={() => { setIsMobileOpen(false); }}
            className={`fixed inset-0 z-40 bg-[#1f1712]/40 backdrop-blur-[2px] md:hidden print:hidden ${
              isBackdropClosing ? 'animate-backdrop-out pointer-events-none' : 'animate-backdrop-in'
            }`}
          />
        )}

        {/* Right Workspace Column (Unified Header + Scrollable Content) */}
        <div className="flex-1 flex flex-col h-full min-w-0 overflow-hidden scroll-timeline-scope">
          {/* Unified Crisp Top Command Bar (Mobile + Desktop) */}
          <header
            style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.45rem)' }}
            className="shrink-0 bg-white/92 backdrop-blur-xl border-b border-family-accent/12 px-3 sm:px-5 md:px-8 pb-2 flex items-center justify-between gap-2 z-30 select-none scroll-elevated-header print:hidden"
          >
            {/* Left: Mobile Menu / Desktop Collapse + Current Screen */}
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => { setIsMobileOpen(true); }}
                className="md:hidden p-1.5 rounded-xl bg-family-bgDark/70 border border-family-accent/15 text-family-text active:scale-95 transition cursor-pointer flex items-center justify-center shrink-0"
                aria-label="Mở menu danh mục"
              >
                <Menu className="w-4 h-4 text-family-accent" />
              </button>

              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(prev => !prev)}
                className="group hidden md:flex p-1.5 rounded-xl bg-family-bgDark/50 hover:bg-family-bgDark border border-family-accent/15 text-family-textMuted hover:text-family-accent btn-spring active:scale-95 cursor-pointer shrink-0"
                title={isSidebarCollapsed ? 'Mở rộng thanh danh mục' : 'Thu gọn thanh danh mục'}
              >
                {isSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4 group-hover:scale-110 transition-transform duration-150" />
                ) : (
                  <PanelLeftClose className="w-4 h-4 group-hover:scale-110 transition-transform duration-150" />
                )}
              </button>

              <div className="flex items-center gap-1.5 min-w-0">
                <span className="hidden sm:flex w-6 h-6 rounded-lg bg-family-accent/10 items-center justify-center shrink-0">
                  <CurrentNavIcon className="w-3.5 h-3.5 text-family-accent" />
                </span>
                <span className="text-xs sm:text-sm font-bold text-family-text truncate">
                  {currentNavItem?.name || 'Family OS'}
                </span>
              </div>
            </div>

            {/* Right: Season + QuickCalculator + QuickNotes + LoveCorner + Screenshot/Share + AI Copilot + Cloud Sync */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <SeasonSelectorButton />
              <QuickCalculatorHeaderButton />
              <QuickNoteHeaderButton />
              <LoveCorner variant="header" isHidden={isCopilotOpen} />

              <button
                type="button"
                data-capture-ignore="true"
                onClick={() =>
                  openShareModal({
                    defaultMode: activeTab === 'dashboard' || activeTab === 'monthly_report' ? 'couple_card' : 'screen',
                    screenTitle: currentNavItem?.name,
                  })
                }
                className="group inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full bg-sky-50/90 hover:bg-sky-100/90 border border-sky-200/80 text-sky-900 btn-spring cursor-pointer active:scale-95 shadow-2xs"
                title="Chụp ảnh màn hình hoặc gửi Thẻ Tóm Tắt qua Messenger"
                aria-label="Chụp và gửi qua Messenger"
              >
                <Camera className="w-3.5 h-3.5 text-sky-600 shrink-0 group-hover:scale-110 transition-transform duration-150" />
                <span className="hidden lg:inline text-[11px] font-bold">Chụp gửi</span>
              </button>

              <button
                type="button"
                onClick={() => setIsCopilotOpen(prev => !prev)}
                className="group inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-indigo-50/90 hover:bg-indigo-100/90 border border-indigo-200/80 text-indigo-900 btn-spring cursor-pointer active:scale-95 shadow-2xs"
                title="Trợ lý Gia đình AI"
              >
                <Bot className="w-3.5 h-3.5 text-indigo-600 shrink-0 group-hover:scale-110 group-hover:-rotate-6 transition-transform duration-150" />
                <span className="text-[11px] font-bold">AI</span>
                <span className="hidden lg:inline text-[11px] font-bold">Trợ lý</span>
              </button>

              <AuthStatusBar />
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="flex-1 overflow-y-auto overflow-x-hidden relative main-scroll-timeline print:overflow-visible print:p-0 print:m-0">
            <div
              id="main-capture-area"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 5.25rem)' }}
              className="max-w-6xl mx-auto px-3 pt-3 sm:px-5 sm:pt-4 md:px-8 md:pt-6 md:pb-12 print:pb-0 print:px-0 print:pt-0 print:max-w-none"
            >
              {children}
            </div>
          </main>
        </div>

        {/* Mobile Bottom Tab Bar */}
        <nav
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 0.25rem)' }}
          className="md:hidden fixed bottom-0 inset-x-0 z-[35] bg-white/96 backdrop-blur-xl border-t border-family-accent/12 px-1.5 pt-1 flex items-center justify-around shadow-[0_-4px_16px_rgba(31,23,18,0.05)] print:hidden select-none"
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
                className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2.5 rounded-xl btn-spring active:scale-95 cursor-pointer min-w-[58px] ${
                  isActive ? 'text-family-accent font-bold' : 'text-family-textMuted hover:text-family-text font-medium'
                }`}
              >
                <span className={`px-2.5 py-0.5 rounded-full transition ${isActive ? 'bg-family-accent/14 scale-105' : ''}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-[10px] leading-tight">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 py-1 px-2.5 rounded-xl text-family-textMuted hover:text-family-text font-medium transition cursor-pointer min-w-[58px]"
          >
            <span className="px-2.5 py-0.5 rounded-full">
              <Menu className="w-4 h-4" />
            </span>
            <span className="text-[10px] leading-tight">Danh mục</span>
          </button>
        </nav>

        <React.Suspense fallback={null}>
          <CopilotChat
            activeTab={activeTab}
            isOpen={isCopilotOpen}
            onToggleOpen={setIsCopilotOpen}
          />
        </React.Suspense>
        {shareSessionId > 0 && (
          <React.Suspense fallback={null}>
            <ShareScreenshotModal
              isOpen={isShareOpen}
              sessionId={shareSessionId}
              onClose={closeShareModal}
              options={shareOptions}
              onOpenSettings={() => setActiveTab('settings')}
            />
          </React.Suspense>
        )}
        <SeasonalEffectsOverlay />
      </div>
    </div>
  );
};

export const Layout: React.FC<LayoutProps> = (props) => (
  <ShareScreenshotProvider>
    <LayoutContent {...props} />
  </ShareScreenshotProvider>
);
