import React, { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { useShareModal } from '../context/ShareContext';
import { useLiquidityBreakdown } from '../hooks/useLiquidityBreakdown';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { runProjection } from '../engines/projectionEngine';
import { calculateIncome } from '../engines/incomeEngine';
import { generateAdvisorAlerts } from '../engines/advisorEngine';
import {
  formatKpiMoneyVNDMillion,
  formatTooltipMoneyVNDMillion,
  formatTableMoneyVNDMillion,
} from '../utils/format';
import { KNOWLEDGE_ITEMS } from '../data/knowledgeItems';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { CustomChartTooltip } from '../components/ui/CustomChartTooltip';
import {
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { 
  Sparkles, 
  TrendingUp, 
  Wallet, 
  BadgeDollarSign, 
  Info, 
  X, 
  Lightbulb, 
  HeartPulse, 
  ArrowRightLeft,
  ChevronRight,
  Droplets,
  AlertTriangle,
  Scale,
  TrendingDown,
  ShieldCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Heart,
  Share2
} from 'lucide-react';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { MoMDeltaBadge } from '../components/ui/MoMDeltaBadge';
import { safeNumber } from '../utils/math';
import { ObservationControls } from '../components/ui/ObservationControls';
import { PageHeader } from '../components/ui/PageHeader';
import { DailyQuote } from '../components/ui/DailyQuote';
import { ReminderWidget } from '../components/ui/ReminderWidget';
import { usePointerSpotlight } from '../hooks/usePointerSpotlight';
import { LoveBurstOverlay, useLoveBurst } from '../components/ui/LoveBurstOverlay';
import { useSeasonalTheme } from '../hooks/useSeasonalTheme';
import {
  SEASON_METADATA,
  getSeasonalHolidayMoment,
  triggerSeasonalShower,
} from '../utils/seasonalTheme';

interface DashboardProps {
  onNavigate?: (tab: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { state, selectedPeriodKey } = useAppContext();
  const { openShareModal } = useShareModal();
  const { totalRemainingSum } = useLiquidityBreakdown('cumulative');

  // State for explanation modal/box
  const [explanationId, setExplanationId] = useState<string | null>(null);
  const [lovePulseTick, setLovePulseTick] = useState(0);
  const [loveSent, setLoveSent] = useState(false);
  const heroSpotlight = usePointerSpotlight<HTMLDivElement>();
  const advisorSpotlight = usePointerSpotlight<HTMLDivElement>();
  const { particles: loveParticles, triggerBurst } = useLoveBurst();
  const { activeSeason } = useSeasonalTheme();
  const activeSeasonMeta = activeSeason ? SEASON_METADATA[activeSeason] : null;
  const seasonalMoment = activeSeason ? getSeasonalHolidayMoment(activeSeason) : null;

  React.useEffect(() => {
    if (!loveSent) return;
    const t = window.setTimeout(() => setLoveSent(false), 2200);
    return () => window.clearTimeout(t);
  }, [loveSent, lovePulseTick]);

  const timeGreeting = React.useMemo(() => {
    const h = new Date().getHours();
    if (h < 11) return 'Chào buổi sáng';
    if (h < 14) return 'Chào buổi trưa';
    if (h < 18) return 'Chào buổi chiều';
    return 'Chào buổi tối';
  }, []);

  // Run projection engine purely (memoized to avoid recomputing on UI interactions)
  const projection = React.useMemo(() => runProjection({
    profile: state.profile,
    incomeSchedule: state.incomeSchedule,
    budgetSchedule: state.budgetSchedule,
    lifeEvents: state.lifeEvents,
    assets: state.assets,
    assumptions: state.assumptions,
    investmentDeals: state.investmentDeals,
    savingsDeposits: state.savingsDeposits,
    sinkingFunds: state.sinkingFunds,
    debts: state.debts,
    projectionAdjustments: state.projectionAdjustments,
    lifeStages: state.lifeStages,
    fundTransfers: state.fundTransfers,
    observationPeriodKey: selectedPeriodKey || undefined,
  }), [
    state.profile, state.incomeSchedule, state.budgetSchedule, state.lifeEvents,
    state.assets, state.assumptions, state.investmentDeals, state.savingsDeposits,
    state.sinkingFunds, state.debts, state.projectionAdjustments, state.lifeStages,
    state.fundTransfers, selectedPeriodKey,
  ]);

  const hasData = projection.monthlyRows.length > 0;
  // const lastRow = hasData ? projection.monthlyRows[projection.monthlyRows.length - 1] : null;

  // Determine current/selected period logic
  const now = new Date();
  const nowMonth = now.getMonth() + 1;
  const nowYear = now.getFullYear();
  const nowKey = `${nowYear}-${String(nowMonth).padStart(2, '0')}`;

  const currentPeriod = hasData
    ? (projection.monthlyRows.find(r => r.period.key === nowKey) || projection.monthlyRows[0])
    : null;

  // Active observation snapshot row + previous month (T-1) comparison row
  const activeRow = (hasData && selectedPeriodKey)
    ? (projection.monthlyRows.find(r => r.period.key === selectedPeriodKey) || currentPeriod)
    : currentPeriod;

  const activeRowPos = activeRow ? projection.monthlyRows.indexOf(activeRow) : -1;
  const prevRow = activeRowPos > 0 ? projection.monthlyRows[activeRowPos - 1] : null;
  const prevLabel = prevRow ? `T${prevRow.period.month}/${prevRow.period.year}` : undefined;

  type ProjectionRow = (typeof projection.monthlyRows)[number];
  const getRowExpenses = (row: ProjectionRow) =>
    (row.budgetedExpensesMonthly ?? row.expensesMonthly) + (row.debtPaymentMonthly || 0);

  const getRowPassiveIncome = (row: ProjectionRow) => {
    const details = calculateIncome({ period: row.period, incomeSchedule: state.incomeSchedule });
    let scheduled = 0;
    if (details && state.incomeCategories) {
      Object.entries(details.breakdown).forEach(([catId, amount]) => {
        const category = state.incomeCategories?.find(c => c.id === catId);
        if (category?.type === 'passive') {
          scheduled += amount;
        }
      });
    }
    const pnl = row.portfolio?.totalPnl || 0;
    return scheduled + (pnl > 0 ? pnl : 0);
  };

  const getRowWarningsCount = (row: ProjectionRow) =>
    projection.warnings.filter(w => w.includes(`Tháng ${row.period.month}/${row.period.year}`)).length;

  const currentPassiveIncome = activeRow ? getRowPassiveIncome(activeRow) : 0;
  const prevPassiveIncome = prevRow ? getRowPassiveIncome(prevRow) : null;

  const currentIncome = activeRow ? activeRow.incomeMonthly : 0;
  const prevIncome = prevRow ? prevRow.incomeMonthly : null;

  const currentInvestment = activeRow ? activeRow.investmentMonthly : 0;
  const prevInvestment = prevRow ? prevRow.investmentMonthly : null;

  const currentSaving = activeRow ? activeRow.savingMonthly : 0;

  const currentExpenses = activeRow ? getRowExpenses(activeRow) : 0;
  const prevExpenses = prevRow ? getRowExpenses(prevRow) : null;

  // Calculate cumulative figures from start month up to the activeRow's index
  const activeIndex = activeRow ? activeRow.period.index : 0;
  const rowsUpToActive = hasData ? projection.monthlyRows.slice(0, activeIndex + 1) : [];
  const monthsElapsed = rowsUpToActive.length;


  let cumulativeSaving = 0;
  let cumulativeInvestment = 0;
  let cumulativeLiquidity = 0;
  let cumulativeDebtReserve = 0;
  let cumulativeUnallocated = 0;
  let cumulativeEventOutflows = 0; // For UI display purposes
  let cumulativePrincipalConsumed = 0; // For math purposes (debt payments)

  rowsUpToActive.forEach((row) => {
    cumulativeSaving += row.savingMonthly;
    cumulativeInvestment += row.investmentMonthly;
    cumulativeLiquidity += row.liquidityMonthly; // includes unspent (-) life events
    cumulativeDebtReserve += row.debtReserveMonthly || 0;
    const unallocated = row.incomeMonthly - row.savingMonthly - row.investmentMonthly - (row.budgetedExpensesMonthly || row.expensesMonthly) - (row.debtReserveMonthly || 0);
    cumulativeUnallocated += unallocated;
    
    cumulativePrincipalConsumed += row.debtPaymentMonthly || 0;
  });

  // Calculate cumulative life events just for UI display (since it's already in liquidityMonthly)
  if (activeRow) {
    const activeDate = { year: activeRow.period.year, month: activeRow.period.month };
    state.lifeEvents.forEach((e) => {
      const eventDate = { year: safeNumber(e.year), month: safeNumber(e.month) };
      const isPastOrCurrent = (eventDate.year < activeDate.year) || 
                            (eventDate.year === activeDate.year && eventDate.month <= activeDate.month);
      if (isPastOrCurrent) {
        cumulativeEventOutflows += Math.abs(safeNumber(e.amount, 0));
      }
    });
  }

  // Cumulative Returns = Current Net Worth - Net Principal Contributed
  // const netPrincipal = startingNetWorth + cumulativeSaving + cumulativeInvestment + cumulativeLiquidity + cumulativeDebtReserve + cumulativeUnallocated - cumulativePrincipalConsumed;
  /* const cumulativeReturns = activeRow 
    ? activeRow.nominalNetWorth - netPrincipal
    : 0; */

  // Calculate Dynamic Financial Health Score (Khoa học, Chuẩn Quốc tế)
  const getRowSavingsRate = (inc: number, exp: number) => (inc > 0 ? ((inc - exp) / inc) * 100 : 0);
  const getRowHealthScore = (row: ProjectionRow) => {
    const exp = getRowExpenses(row);
    const rate = getRowSavingsRate(row.incomeMonthly, exp);
    const rateScore = Math.min(40, rate * 0.8); // 40 points if savingsRate >= 50%
    const activeCapital = Object.values(row.portfolio.assets).reduce((sum, a) => sum + a.endingBalance, 0);
    const allocScore = row.nominalNetWorth > 0 ? Math.min(30, (activeCapital / row.nominalNetWorth) * 30) : 0;
    const fScore = Math.min(20, (row.fireProgress || 0) * 0.2);
    const warnCnt = getRowWarningsCount(row);
    const defScore = Math.max(10 - warnCnt * 5, 0);
    return Math.round(rateScore + allocScore + fScore + defScore);
  };

  const savingsRate = getRowSavingsRate(currentIncome, currentExpenses);
  const prevSavingsRate = prevRow && prevIncome !== null && prevExpenses !== null
    ? getRowSavingsRate(prevIncome, prevExpenses)
    : null;

  const warningsCount = activeRow ? getRowWarningsCount(activeRow) : 0;
  const healthScore = activeRow ? getRowHealthScore(activeRow) : 0;
  const prevHealthScore = prevRow ? getRowHealthScore(prevRow) : null;

  // Render chart data from yearly rows
  /* const yearlyChartData = projection.yearlyRows.map((row) => ({
    year: `Năm ${row.year}`,
    'Tài sản ròng (Danh nghĩa)': Math.round(row.nominalNetWorth),
    'Tài sản ròng (Thực tế)': Math.round(row.realNetWorth),
    'Hạn mức FIRE': Math.round(row.fireTarget),
    'Tổng thu nhập': Math.round(row.totalIncomeYearly),
    'Tổng chi phí': Math.round(row.totalExpensesYearly),
  })); */

  // Find expected FIRE target age
  const fireCrossingRow = projection.monthlyRows.find((r) => r.nominalNetWorth >= r.fireTarget);
  const fireAgeHusband = fireCrossingRow ? fireCrossingRow.period.husbandAge : null;
  const fireYear = fireCrossingRow ? fireCrossingRow.period.year : null;

  // Determine explanation item from knowledge data
  const explanationItem = KNOWLEDGE_ITEMS.find((item) => item.id === explanationId);

  // Scanning upcoming events (within 6 months of observed month)
  const upcomingEvents = activeRow
    ? state.lifeEvents.filter((e) => {
        const eventMonths = safeNumber(e.year) * 12 + safeNumber(e.month);
        const activeMonths = activeRow.period.year * 12 + activeRow.period.month;
        return eventMonths > activeMonths && eventMonths <= activeMonths + 6;
      })
    : [];

  // Generate dynamic AI observations based purely on the observed month
  const advisorAlerts = activeRow ? generateAdvisorAlerts(state, projection, activeRow.period.key) : [];
  
  const aiComments: string[] = [];
  if (savingsRate < 20) {
    aiComments.push(`⚠️ Tỷ lệ tích lũy tháng này đang ở mức thấp (${savingsRate.toFixed(1)}%). Hãy cân nhắc cắt giảm chi tiêu không thiết yếu.`);
  } else {
    aiComments.push(`📈 Tỷ lệ tích lũy tháng này đạt mức lý tưởng (${savingsRate.toFixed(1)}%), hỗ trợ tích lũy vốn đầu tư nhanh chóng.`);
  }

  if (upcomingEvents.length > 0) {
    const nextEvent = upcomingEvents[0];
    aiComments.push(`🔔 Sắp có sự kiện "${nextEvent.name}" diễn ra vào tháng ${nextEvent.month}/${nextEvent.year} với ngân sách ${nextEvent.amount}M. Hãy giữ tính thanh khoản trong ví Tiền chờ phân bổ.`);
  }

  if (warningsCount > 0) {
    aiComments.push(`🚨 Động cơ phát hiện cảnh báo thâm hụt tài chính trong tháng quan sát này. Vui lòng rà soát bảng phân bổ chi phí.`);
  } else if (fireYear && activeRow && activeRow.period.year < fireYear) {
    aiComments.push(`✨ Gia đình đang đi đúng lộ trình đạt tự do tài chính (FIRE) vào năm ${fireYear} ở tuổi chồng là ${fireAgeHusband}.`);
  }

  // Health score evaluation label
  const getHealthLabel = (score: number) => {
    if (score >= 80) return { label: 'Tối ưu / Xuất sắc', color: 'text-green-700 bg-green-50', ringColor: '#16a34a', trackColor: 'rgba(22, 163, 74, 0.16)' };
    if (score >= 60) return { label: 'An toàn / Khá', color: 'text-teal-700 bg-teal-50', ringColor: '#0d9488', trackColor: 'rgba(13, 148, 136, 0.16)' };
    if (score >= 40) return { label: 'Cần cải thiện', color: 'text-amber-700 bg-amber-50', ringColor: '#d97706', trackColor: 'rgba(217, 119, 6, 0.18)' };
    return { label: 'Cảnh báo rủi ro', color: 'text-red-600 bg-red-50', ringColor: '#dc2626', trackColor: 'rgba(220, 38, 38, 0.16)' };
  };
  const healthMeta = getHealthLabel(healthScore);
  const clampedHealthScore = Math.max(0, Math.min(100, healthScore));

  // SVG Circular progress configurations
  // const radius = 22;
  // const circumference = 2 * Math.PI * radius;
  // const strokeDashoffset = circumference - (Math.max(1, Math.min(100, healthScore)) / 100) * circumference;

  // Pre-calculate values for the 6 Net Worth pillars for the current active row
  const valInvest = activeRow?.portfolio?.assets ? Object.values(activeRow.portfolio.assets).reduce((sum, a) => sum + a.endingBalance, 0) : 0;
  const valIdle = (activeRow?.portfolio?.unallocatedEndingBalance || 0) + (activeRow?.unallocatedCashBalance || 0);
  const valSaving = (activeRow?.portfolio?.savingsBalance || 0) + (activeRow?.savingBalance || 0);
  const valLiving = totalRemainingSum;
  const valDebtRes = activeRow?.debtReserveBalance || 0;
  const valSinking = (activeRow?._activeSinkingFundsUnallocated ?? (activeRow?.portfolio?.assets ? Object.values(activeRow.portfolio.assets).reduce((sum, a) => sum + (a.earmarkedEndingBalance || 0), 0) : 0)) +
                     (activeRow?._activeSinkingFundsSaving || 0) +
                     (activeRow?._activeSinkingFundsExpenseSurplus || 0) +
                     (activeRow?._activeSinkingFundsDebtReserve || 0);

  const netWorthChartData = [
    { name: 'Đầu tư dài hạn', value: valInvest, fill: '#9333ea' },
    { name: 'Tiền rảnh rỗi', value: valIdle, fill: '#0d9488' },
    { name: 'Tiết kiệm', value: valSaving, fill: '#d97706' },
    { name: 'Quỹ sinh hoạt', value: valLiving, fill: '#2563eb' },
    { name: 'Dự phòng nợ', value: valDebtRes, fill: '#e11d48' },
    { name: 'Quỹ mục tiêu', value: valSinking, fill: '#4f46e5' },
  ].filter(item => item.value > 0);

  return (
    <div className="space-y-6 tabular-nums">
      {/* Page Header */}
      <PageHeader
        icon={<LayoutDashboard className="w-5 h-5 text-indigo-600" />}
        title="Tổng quan tài chính gia đình"
        helpText="Bản sao kỹ thuật số hiển thị KPIs động, AI Twin Advisor và phân tích tài sản ròng/dòng tiền."
        subtitle={
          <>
            Bản sao kỹ thuật số tài chính (Financial Digital Twin) của hai vợ chồng{' '}
            <strong className="text-family-text">{state.profile.husbandName} &amp; {state.profile.wifeName}</strong>.
          </>
        }
        actions={<ObservationControls />}
      />

      {/* Tổ Ấm Song Sinh · 2027 Atmospheric Family × Spatial Tech Card */}
      <div
        {...heroSpotlight}
        className={`group spot-surface rounded-2xl border bg-gradient-to-r p-3.5 sm:p-4 shadow-sm hover:shadow-md transition print:hidden ${
          activeSeasonMeta
            ? activeSeasonMeta.heroSurfaceClass
            : 'border-rose-200/60 from-rose-50/75 via-amber-50/55 to-indigo-50/70 hover:border-rose-300/75'
        }`}
      >
        <div aria-hidden="true" className="tech-dot-grid absolute inset-0 rounded-2xl pointer-events-none opacity-80" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="holo-family-ring p-[2.5px] rounded-2xl shrink-0 shadow-xs">
              <div className="w-11 h-11 rounded-[14px] overflow-hidden bg-white">
                <img src="/images/couple_avatar.jpg" alt="Tổ ấm hai vợ chồng" className="w-full h-full object-cover" />
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-serif font-bold text-family-text">
                  {timeGreeting}, Tổ ấm{' '}
                  <span className="text-rose-600">{state.profile.husbandName}</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 40 12"
                    className="inline-block w-8 h-3 mx-1 -mt-0.5 text-rose-400"
                  >
                    <path
                      d="M2 6 C 12 2, 16 10, 20 6 C 24 2, 28 10, 38 6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      className="couple-signal-line"
                    />
                    <circle cx="20" cy="6" r="2.2" fill="#f43f5e" />
                  </svg>
                  <span className="text-indigo-700">{state.profile.wifeName}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/85 border border-indigo-200/80 text-indigo-700 shadow-2xs">
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  Twin OS · 2027
                </span>
                <HelpTooltip text="Không gian kết nối Tổ ấm Yêu thương & Công nghệ Digital Twin 2027: hiển thị nhịp đồng hành hai vợ chồng và cho phép gửi tia lửa yêu thương tức thì." />
              </div>

              <div className="flex items-center gap-2 flex-wrap text-[11px] text-family-textMuted">
                <span>
                  Hành trình kỳ <strong className="text-family-text">T{activeRow?.period.month}/{activeRow?.period.year}</strong> · {monthsElapsed} tháng đồng hành
                </span>
                <span className="text-family-accent/50">•</span>
                <span className="font-semibold text-emerald-700">
                  Sức khỏe {healthScore}/100 ({healthMeta.label})
                </span>
                {activeSeasonMeta && seasonalMoment && (
                  <>
                    <span className="text-family-accent/50">•</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        triggerSeasonalShower({ x: e.clientX, y: e.clientY });
                      }}
                      title="Chạm để tung phép màu mùa hiện tại"
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition hover:scale-[1.03] active:scale-95 cursor-pointer ${activeSeasonMeta.badgeClassName}`}
                    >
                      <span>{seasonalMoment}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div data-capture-ignore="true" className="flex flex-wrap items-center gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={() =>
                openShareModal({
                  defaultMode: 'couple_card',
                  filenamePrefix: `Tong_Quan_T${activeRow?.period.month ?? 1}_${activeRow?.period.year ?? 2026}`,
                  screenTitle: 'Tổng quan tài chính gia đình',
                })
              }
              className="btn-spring inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 text-white text-xs font-bold shadow-2xs hover:shadow-sm active:scale-95 cursor-pointer"
              title="Chụp màn hình hoặc gửi Thẻ Tóm Tắt qua Messenger cho vợ/chồng"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Gửi tóm tắt</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                setLovePulseTick((t) => t + 1);
                setLoveSent(true);
                const origin =
                  e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : e.currentTarget;
                triggerBurst(origin);
                if ('x' in origin) {
                  triggerSeasonalShower(origin);
                } else {
                  triggerSeasonalShower();
                }
              }}
              className="btn-spring inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white border border-rose-200/90 hover:border-rose-300 text-rose-600 text-xs font-bold shadow-2xs hover:shadow-sm active:scale-95 cursor-pointer"
              title="Gửi nhịp tim & năng lượng tích cực cho tổ ấm"
            >
              <Heart
                key={lovePulseTick}
                className={`w-4 h-4 fill-rose-500 text-rose-500 ${
                  lovePulseTick > 0 ? 'animate-heart-pop' : ''
                }`}
              />
              <span>{loveSent ? 'Đã gửi nhịp yêu thương!' : 'Gửi nhịp yêu thương'}</span>
            </button>
          </div>
        </div>
      </div>

      <LoveBurstOverlay particles={loveParticles} />

      <DailyQuote />

      <ReminderWidget />

      {/* Monthly Report Quick Link Banner */}
      {onNavigate && (
        <div className="group flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-indigo-500/10 border border-emerald-500/20 hover:border-emerald-500/35 hover:shadow-md backdrop-blur-sm transition print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-700 flex items-center justify-center font-bold shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-family-text flex items-center gap-1.5">
                Báo Cáo Tài Chính Tháng T{activeRow?.period.month}/{activeRow?.period.year} đã sẵn sàng
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-100 text-emerald-800 font-normal">Mới</span>
              </p>
              <p className="text-[11px] text-family-textLight">
                Xem đánh giá 4 trụ cột, thu chi thực tế, điểm số sức khỏe và in ấn bản tổng kết gia đình.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('monthly_report')}
            className="group/btn px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold btn-spring active:scale-95 shadow-2xs hover:shadow-xs cursor-pointer flex items-center gap-1 shrink-0 ml-2"
          >
            <span>Mở báo cáo</span>
            <ChevronRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform duration-150" />
          </button>
        </div>
      )}

      {/* KPI & Health Score Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 print:grid-cols-3 gap-4 stagger-grid">
        {/* Income Card */}
        <Card isKpi className="group border-l-family-accent overflow-hidden relative bg-gradient-to-br from-amber-50/80 to-white/70 backdrop-blur-md shadow-sm">
          <div className="absolute top-0 right-0 w-20 h-20 bg-amber-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-amber-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <Wallet className="w-3 h-3 shrink-0" />
                Khoản thu
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => { setExplanationId('permanent_income_hypothesis'); }} className="shrink-0 text-amber-500/70 hover:text-amber-600 transition-colors cursor-pointer" title="Giải thích ý nghĩa">
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
                  <Wallet className="w-4 h-4 text-amber-600" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xl font-extrabold text-family-text leading-none">
                <AnimatedNumber value={currentIncome} formatFn={formatKpiMoneyVNDMillion} />
              </div>
              <MoMDeltaBadge
                current={currentIncome}
                previous={prevIncome}
                prevLabel={prevLabel}
                formatKind="money"
                polarity="higher_good"
              />
            </div>
          </CardContent>
        </Card>

        {/* Investment Card */}
        <Card isKpi className="group border-l-green overflow-hidden relative bg-gradient-to-br from-emerald-50/80 to-white/70 backdrop-blur-md shadow-sm">
          <div className="absolute top-0 right-0 w-20 h-20 bg-emerald-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-emerald-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3 shrink-0" />
                Khoản đầu tư
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => { setExplanationId('modern_portfolio_theory'); }} className="shrink-0 text-emerald-500/70 hover:text-emerald-600 transition-colors cursor-pointer" title="Giải thích ý nghĩa">
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xl font-extrabold text-family-text leading-none">
                <AnimatedNumber value={currentInvestment} formatFn={formatKpiMoneyVNDMillion} />
              </div>
              <MoMDeltaBadge
                current={currentInvestment}
                previous={prevInvestment}
                prevLabel={prevLabel}
                formatKind="money"
                polarity="higher_good"
              />
            </div>
          </CardContent>
        </Card>

        {/* Expense Card */}
        <Card isKpi className="group border-l-teal overflow-hidden relative bg-gradient-to-br from-teal-50/80 to-white/70 backdrop-blur-md shadow-sm">
          <div className="absolute top-0 right-0 w-20 h-20 bg-teal-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-teal-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <BadgeDollarSign className="w-3 h-3 shrink-0" />
                Khoản chi
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => { setExplanationId('harvard_study'); }} className="shrink-0 text-teal-500/70 hover:text-teal-600 transition-colors cursor-pointer" title="Giải thích ý nghĩa">
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 h-8 rounded-xl bg-teal-500/15 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
                  <BadgeDollarSign className="w-4 h-4 text-teal-600" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xl font-extrabold text-family-text leading-none">
                <AnimatedNumber value={currentExpenses} formatFn={formatKpiMoneyVNDMillion} />
              </div>
              <MoMDeltaBadge
                current={currentExpenses}
                previous={prevExpenses}
                prevLabel={prevLabel}
                formatKind="money"
                polarity="lower_good"
              />
            </div>
          </CardContent>
        </Card>

        {/* Savings Rate Card */}
        <Card isKpi className="group border-l-purple overflow-hidden relative bg-gradient-to-br from-violet-50/80 to-white/70 backdrop-blur-md shadow-sm">
          <div className="absolute top-0 right-0 w-20 h-20 bg-violet-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-violet-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                Tỷ lệ tích lũy
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => { setExplanationId('trinity_study'); }} className="shrink-0 text-violet-500/70 hover:text-violet-600 transition-colors cursor-pointer" title="Giải thích ý nghĩa">
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 h-8 rounded-xl bg-violet-500/15 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
                  <ArrowRightLeft className="w-4 h-4 text-violet-600" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
                <div className="text-xl font-extrabold text-family-text leading-none">
                  <AnimatedNumber value={savingsRate} formatFn={(v) => `${v.toFixed(1)}%`} />
                </div>
                <span className={`text-[9px] font-medium ${savingsRate >= 20 ? 'text-emerald-600/80' : 'text-rose-500/80'}`}>
                  {savingsRate >= 20 ? '✓ Mục tiêu ≥ 20%' : '↓ Mục tiêu ≥ 20%'}
                </span>
              </div>
              <MoMDeltaBadge
                current={savingsRate}
                previous={prevSavingsRate}
                prevLabel={prevLabel}
                formatKind="percent"
                polarity="higher_good"
              />
            </div>
          </CardContent>
        </Card>

        {/* PCF Card */}
        <Card isKpi className="group border-l-blue overflow-hidden relative bg-gradient-to-br from-blue-50/80 to-white/70 backdrop-blur-md shadow-sm">
          <div className="absolute top-0 right-0 w-20 h-20 bg-blue-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-blue-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 shrink-0" />
                Thụ động
              </span>
              <div className="flex items-center gap-1">
                <button onClick={() => { setExplanationId('trinity_study'); }} className="shrink-0 text-blue-500/70 hover:text-blue-600 transition-colors cursor-pointer" title="Giải thích ý nghĩa">
                  <Info className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 h-8 rounded-xl bg-blue-500/15 flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200">
                  <Sparkles className="w-4 h-4 text-blue-600" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xl font-extrabold text-family-text leading-none">
                <AnimatedNumber value={currentPassiveIncome} formatFn={formatKpiMoneyVNDMillion} />
              </div>
              <MoMDeltaBadge
                current={currentPassiveIncome}
                previous={prevPassiveIncome}
                prevLabel={prevLabel}
                formatKind="money"
                polarity="higher_good"
              />
            </div>
          </CardContent>
        </Card>

        {/* Health Score Card */}
        <Card isKpi className="group border-l-yellow-600 overflow-hidden relative bg-gradient-to-br from-yellow-50/80 to-white/70 backdrop-blur-md shadow-sm md:col-span-3 lg:col-span-1">
          <div className="absolute top-0 right-0 w-20 h-20 bg-yellow-400/10 rounded-full -translate-y-4 translate-x-4 group-hover:scale-125 transition-transform duration-500" />
          <CardContent className="p-4 flex flex-col justify-between min-h-[7rem] gap-2 relative z-10">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold text-yellow-700/80 uppercase tracking-wider flex items-center gap-1.5">
                <HeartPulse className="w-3 h-3 shrink-0" />
                Sức khỏe TC
              </span>
              <div className="progress-ring-wrapper group-hover:scale-110 transition-transform duration-200">
                <progress
                  value={clampedHealthScore}
                  max={100}
                  aria-label="Điểm sức khỏe tài chính"
                  aria-valuetext={`${healthScore} trên 100 điểm — ${healthMeta.label}`}
                  style={{
                    '--ring-value': clampedHealthScore,
                    '--ring-color': healthMeta.ringColor,
                    '--ring-track': healthMeta.trackColor,
                    '--ring-size': '34px',
                    '--ring-thickness': '3.5px',
                  } as React.CSSProperties}
                  className="health-progress-ring"
                />
                <span className="progress-ring-content" aria-hidden="true">
                  <HeartPulse className="w-3.5 h-3.5 text-yellow-700" />
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
                <div className="text-xl font-extrabold text-family-text leading-none flex items-baseline gap-1">
                  <AnimatedNumber value={healthScore} formatFn={(v) => Math.round(v).toString()} />
                  <span className="text-[10px] font-normal text-family-textMuted">/ 100</span>
                </div>
                <span className={`text-[9px] font-bold ${healthMeta.color} inline-block px-1.5 py-0.5 rounded-md`}>
                  {healthMeta.label}
                </span>
              </div>
              <MoMDeltaBadge
                current={healthScore}
                previous={prevHealthScore}
                prevLabel={prevLabel}
                formatKind="points"
                polarity="higher_good"
              />
            </div>
          </CardContent>
          {/* Linear Progress Bar */}
          <div className="absolute bottom-0 left-0 w-full h-1 bg-yellow-200/60">
            <div 
              className="h-full bg-gradient-to-r from-yellow-400 to-yellow-600 transition-all duration-1000 ease-out" 
              style={{ width: `${clampedHealthScore}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Explanation Box when active */}
      {explanationItem && (
        <Card className="bg-family-accent/5 border-family-accent/30 relative">
          <button
            onClick={() => { setExplanationId(null); }}
            className="absolute top-3 right-3 text-family-textLight hover:text-family-text p-1"
          >
            <X className="w-4 h-4" />
          </button>
          <CardHeader className="pb-1.5">
            <CardTitle className="text-xs font-serif font-bold text-family-text flex items-center gap-2">
              <Info className="w-4 h-4 text-family-accent" /> Giải thích lý thuyết: {explanationItem.name}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-family-textMuted space-y-2">
            <p><strong>Bản chất:</strong> {explanationItem.simpleMeaning}</p>
            <p><strong>Ứng dụng gia đình:</strong> {explanationItem.familyApplication}</p>
            <p className="text-family-textLight italic"><strong>Minh họa số học:</strong> {explanationItem.numericExample}</p>
          </CardContent>
        </Card>
      )}

      {/* Main Dashboard Section: AI Advisor & Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-3 print:grid-cols-3 gap-6">
        {/* AI Advisor Panel */}
        <Card
          {...advisorSpotlight}
          className="scroll-reveal spot-surface lg:col-span-2 bg-gradient-to-br from-family-bgDark/40 via-white/60 to-indigo-50/35 border-family-accent/15 relative overflow-hidden"
        >
          <div aria-hidden="true" className="tech-dot-grid absolute inset-0 pointer-events-none" />
          <div className="absolute top-0 right-0 w-32 h-32 bg-family-accent/5 rounded-full filter blur-2xl" />
          <CardHeader className="pb-2 relative z-10">
            <CardTitle className="text-base flex items-center gap-2 flex-wrap text-family-text font-serif">
              <Sparkles className="w-5 h-5 text-family-accent animate-pulse" />
              <span>Tài Sản Song Sinh (Financial AI Advisor)</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-sans font-bold bg-indigo-50 text-indigo-700 border border-indigo-200/80">
                Twin OS · 2027
              </span>
            </CardTitle>
            <CardDescription className="text-xs">
              Ý kiến nhận xét độc lập và gợi ý định hướng cấu trúc tích lũy từ AI Twin.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* dynamic monthly AI advice */}
            <div className="bg-white/40 border border-family-accent/10 p-4 rounded-2xl space-y-2">
              <h5 className="text-[10px] font-bold text-family-accent uppercase tracking-wider flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" /> Nhận xét tháng {activeRow?.period.month}/{activeRow?.period.year}
              </h5>
              <div className="space-y-2">
                {aiComments.map((c, i) => (
                  <p key={i} className="text-xs text-family-text font-medium flex items-start gap-2">
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 mt-0.5 text-family-accent" />
                    <span>{c}</span>
                  </p>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {advisorAlerts.map(alert => {
                let colorClass = "text-family-text bg-white border border-gray-200";
                let iconClass = "text-gray-500";
                
                if (alert.type === 'danger') {
                  colorClass = "text-red-900 bg-red-50 border border-red-200";
                  iconClass = "text-red-600";
                } else if (alert.type === 'warning') {
                  colorClass = "text-amber-900 bg-amber-50 border border-amber-200";
                  iconClass = "text-amber-600";
                } else if (alert.type === 'success') {
                  colorClass = "text-emerald-900 bg-emerald-50 border border-emerald-200";
                  iconClass = "text-emerald-600";
                } else if (alert.type === 'info') {
                  colorClass = "text-blue-900 bg-blue-50 border border-blue-200";
                  iconClass = "text-blue-600";
                }

                // Map icon string to component
                const getIcon = () => {
                  switch(alert.icon) {
                    case 'alert-triangle': return <AlertTriangle className={`w-5 h-5 ${iconClass}`} />;
                    case 'droplets': return <Droplets className={`w-5 h-5 ${iconClass}`} />;
                    case 'scale': return <Scale className={`w-5 h-5 ${iconClass}`} />;
                    case 'trending-down': return <TrendingDown className={`w-5 h-5 ${iconClass}`} />;
                    case 'shield-check': return <ShieldCheck className={`w-5 h-5 ${iconClass}`} />;
                    default: return <Info className={`w-5 h-5 ${iconClass}`} />;
                  }
                };

                return (
                  <div key={alert.id} className={`p-4 rounded-xl flex items-start gap-3 ${colorClass} shadow-sm transition hover:shadow-md`}>
                    <div className="mt-0.5 p-1.5 bg-white/50 rounded-lg shadow-sm">
                      {getIcon()}
                    </div>
                    <div className="space-y-1.5 flex-1">
                      <h5 className="text-[11px] font-bold uppercase tracking-wider">{alert.title}</h5>
                      <p className="text-[13px] font-medium leading-relaxed opacity-90">{alert.message}</p>
                      {alert.suggestion && (
                        <div className="mt-2 pt-2 border-t border-black/5">
                          <p className="text-xs italic opacity-80 flex items-start gap-1">
                            <Lightbulb className="w-4 h-4 shrink-0 inline-block -mt-0.5" /> 
                            <span>{alert.suggestion}</span>
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Visual Cashflow Breakdown Card (Sankey-like flow) */}
        <Card className="scroll-reveal border-family-accent/15 bg-white/70 shadow-sm flex flex-col justify-between">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold uppercase tracking-wider text-family-text flex items-center gap-1.5">
              <span>📊</span> Cấu trúc luồng tiền tháng
            </CardTitle>
            <CardDescription className="text-xs">
              Mô tả phân rã phân bổ Khoản thu tháng {activeRow?.period.month}/{activeRow?.period.year}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5 flex-1 flex flex-col justify-center">
            {/* Inflow */}
            <div className="bg-family-accent/5 border border-family-accent/15 p-3 rounded-2xl">
              <div className="flex justify-between items-center text-xs font-bold text-family-text">
                <span>Khoản thu (Tiền vào)</span>
                <span className="text-family-accent">{formatTableMoneyVNDMillion(activeRow ? activeRow.incomeMonthly : 0)}</span>
              </div>
            </div>

            {/* Outflow Breakdown */}
            <div className="space-y-2 border-l-2 border-dashed border-family-accent/20 pl-4 py-1 ml-4">
              <div className="flex justify-between items-center text-[11px] font-semibold text-family-textMuted">
                <span className="flex items-center gap-1">🔴 Khoản chi sinh hoạt:</span>
                <span>-{formatTableMoneyVNDMillion(currentExpenses)}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] font-semibold text-green-700">
                <span className="flex items-center gap-1">🟢 Đầu tư tích lũy:</span>
                <span>+{formatTableMoneyVNDMillion(currentInvestment)}</span>
              </div>
              <div className="flex justify-between items-center text-[11px] font-semibold text-purple-700">
                <span className="flex items-center gap-1">🟣 Quỹ tiết kiệm:</span>
                <span>+{formatTableMoneyVNDMillion(currentSaving)}</span>
              </div>
              {(activeRow && activeRow.debtReserveMonthly > 0) && (
                <div className="flex justify-between items-center text-[11px] font-semibold text-amber-600">
                  <span className="flex items-center gap-1">🟠 Dự phòng nợ:</span>
                  <span>+{formatTableMoneyVNDMillion(activeRow.debtReserveMonthly)}</span>
                </div>
              )}
              {(activeRow && Math.max(0, activeRow.incomeMonthly - currentExpenses - currentInvestment - currentSaving - (activeRow.debtReserveMonthly || 0)) > 0) && (
                <div className="flex justify-between items-center text-[11px] font-semibold text-blue-700">
                  <span className="flex items-center gap-1">🔵 Chưa phân bổ:</span>
                  <span>+{formatTableMoneyVNDMillion(Math.max(0, activeRow.incomeMonthly - currentExpenses - currentInvestment - currentSaving - (activeRow.debtReserveMonthly || 0)))}</span>
                </div>
              )}
            </div>

            {/* Accounting Formula equation */}
            <div className="bg-family-bgDark/30 border border-family-accent/5 p-3 rounded-2xl mt-auto">
              <div className="flex justify-between items-center text-[10px] text-family-textMuted">
                <span className="font-bold">Phương trình:</span>
                <span>Thu = Chi + ĐT + TK + Nợ + Dư</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Point-in-Time Net Worth Structure Card */}
      {activeRow && (
        <Card className="scroll-reveal border border-family-accent/15 bg-family-bgDark/35 shadow-sm p-5">
          <div className="border-b border-family-accent/10 pb-3 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm text-family-text uppercase tracking-wider flex items-center gap-2">
                Cấu trúc Tài sản ròng <HelpTooltip text="Giá trị hiện tại của các tài sản bạn đang nắm giữ, bao gồm tiền mặt, tiết kiệm, các quỹ mục tiêu và khoản đầu tư." />
              </h4>
              <p className="text-xs text-family-textMuted mt-0.5">
                Phân rã các loại tài sản đang sở hữu tại tháng quan sát ({activeRow.period.month < 10 ? `0${activeRow.period.month}` : activeRow.period.month}/{activeRow.period.year}).
              </p>
            </div>
            <div className="bg-family-accent/10 border border-family-accent/25 px-3 py-1 rounded-xl text-center">
              <span className="text-[10px] text-family-textMuted font-bold uppercase block">Thời gian trôi qua</span>
              <span className="text-sm font-extrabold text-family-accent">{monthsElapsed} tháng</span>
            </div>
          </div>

          <div className="flex flex-col xl:flex-row gap-6 mt-4">
            {/* Left side: The 6 boxes */}
            <div className="flex-1 flex flex-col justify-between">
              <div className="grid grid-cols-2 md:grid-cols-3 print:grid-cols-3 gap-3 stagger-grid">
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">1. Đầu tư dài hạn</span>
                  <span className="text-[15px] font-extrabold text-purple-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valInvest)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">BĐS, Cổ phiếu, Vàng...</span>
                </div>
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">2. Tiền rảnh rỗi</span>
                  <span className="text-[15px] font-extrabold text-teal-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valIdle)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">Chưa phân bổ</span>
                </div>
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">3. Tiết kiệm</span>
                  <span className="text-[15px] font-extrabold text-amber-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valSaving)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">Sổ tiết kiệm / Tích lũy</span>
                </div>
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">4. Quỹ sinh hoạt</span>
                  <span className="text-[15px] font-extrabold text-blue-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valLiving)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">Dư thừa trong các phong bì</span>
                </div>
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">5. Dự phòng nợ</span>
                  <span className="text-[15px] font-extrabold text-rose-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valDebtRes)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">Quỹ dự phòng gốc</span>
                </div>
                <div className="bg-family-bgDark/20 hover:bg-white/70 hover:border-family-accent/20 hover:shadow-xs transition p-3 rounded-xl border border-family-accent/5">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase tracking-wider block">6. Quỹ mục tiêu</span>
                  <span className="text-[15px] font-extrabold text-indigo-600 block mt-1">
                    {formatKpiMoneyVNDMillion(valSinking)}
                  </span>
                  <span className="text-[9px] text-family-textMuted mt-0.5 block italic">Sinking Funds</span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-family-accent/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-family-accent/5 p-4 rounded-xl">
                <div className="text-xs text-family-textMuted">
                  <span className="font-bold text-family-text">Tổng kết:</span> Tài sản ròng = (1) + (2) + (3) + (4) + (5) + (6)
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-family-textMuted font-bold uppercase block">Tổng Tài sản ròng</span>
                  <span className="text-lg font-extrabold text-family-accent">
                    <AnimatedNumber
                      value={valInvest + valIdle + valSaving + valLiving + valDebtRes + valSinking}
                      formatFn={formatKpiMoneyVNDMillion}
                    />
                  </span>
                </div>
              </div>
            </div>

            {/* Right side: The Chart */}
            <div className="w-full xl:w-[350px] bg-white/40 rounded-xl border border-family-accent/10 p-4 flex flex-col items-center justify-center">
              <span className="text-[10px] font-bold text-family-text uppercase tracking-wider mb-2">Tỷ trọng Phân bổ</span>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={netWorthChartData}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                    >
                      {netWorthChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip 
                      content={<CustomChartTooltip formatter={(val: any) => formatTooltipMoneyVNDMillion(val)} />} 
                    />
                    <Legend 
                      layout="vertical" 
                      verticalAlign="middle" 
                      align="right"
                      wrapperStyle={{ fontSize: 10 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Footer Actions */}
      <div className="flex justify-center pt-6 pb-4 print:hidden">
        <button 
          onClick={() => window.print()}
          className="flex items-center gap-2 px-6 py-2.5 bg-white border border-gray-200 hover:border-family-accent hover:bg-family-accent/5 hover:text-family-accent text-gray-700 rounded-xl transition shadow-sm text-sm font-semibold group"
        >
          <svg className="w-5 h-5 text-gray-400 group-hover:text-family-accent transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          Xuất Báo Cáo PDF
        </button>
      </div>

    </div>
  );
};
