import React, { useMemo } from 'react';
import { useAppContext } from '../../context/AppContext';
import { analyzeExpense } from '../../engines/expenseEngine';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { HelpTooltip } from '../ui/HelpTooltip';
import { formatTableMoneyVNDMillion, formatAxisMoneyVNDMillion } from '../../utils/format';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  Legend,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ComposedChart,
  Area,
  ReferenceLine,
  Scatter,
} from 'recharts';
import { PieChart as PieChartIcon } from 'lucide-react';
import type { BudgetGroup } from '../../types/budget';

const CustomExpenseTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const totalActual = data.actual;
    const budget = data.budget;
    const diff = budget - totalActual;
    const isOverBudget = diff < -0.005;

    return (
      <div className="bg-white border border-family-accent/20 shadow-family-md rounded-2xl p-3.5 min-w-[215px] tabular-nums">
        <p className="font-bold text-xs text-family-text mb-2 border-b border-family-accent/10 pb-1.5 uppercase tracking-wider">
          Kỳ {label}
        </p>
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between gap-4">
            <span className="text-family-textMuted">Ngân sách hạn mức:</span>
            <span className="font-bold text-amber-600">{formatTableMoneyVNDMillion(budget)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-family-textMuted">Chi thường xuyên:</span>
            <span className="font-bold text-sky-600">{formatTableMoneyVNDMillion(data.regularActual)}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-family-textMuted">Chi linh hoạt:</span>
            <span className="font-bold text-rose-600">{formatTableMoneyVNDMillion(data.flexibleActual)}</span>
          </div>
          <div className="flex justify-between gap-4 pt-1.5 border-t border-dashed border-family-accent/15 mt-1">
            <span className="text-family-text font-semibold">Tổng chi thực tế:</span>
            <span className="font-extrabold text-family-text">{formatTableMoneyVNDMillion(totalActual)}</span>
          </div>
          <div className={`flex justify-between gap-4 pt-1 font-bold ${isOverBudget ? 'text-red-600' : 'text-emerald-600'}`}>
            <span>{isOverBudget ? 'Vượt ngân sách:' : 'Tiết kiệm được:'}</span>
            <span>{isOverBudget ? '-' : '+'}{formatTableMoneyVNDMillion(Math.abs(diff))}</span>
          </div>
        </div>
      </div>
    );
  }
  return null;
};

export interface ExpenseDashboardProps {
  filter: BudgetGroup | 'all';
  setFilter: (f: BudgetGroup | 'all') => void;
}

export const ExpenseDashboard: React.FC<ExpenseDashboardProps> = ({ filter, setFilter }) => {
  const { state, selectedPeriodKey } = useAppContext();

  const activeBudget = useMemo(() => {
    let budget = state.budgetSchedule.length > 0 ? state.budgetSchedule[state.budgetSchedule.length - 1] : null;
    if (selectedPeriodKey && state.budgetSchedule.length > 0) {
      const [y, m] = selectedPeriodKey.split('-').map(Number);
      const pastOrActive = state.budgetSchedule.filter(b => b.effectiveYear < y || (b.effectiveYear === y && b.effectiveMonth <= m));
      if (pastOrActive.length > 0) {
        pastOrActive.sort((a, b) => (a.effectiveYear * 12 + a.effectiveMonth) - (b.effectiveYear * 12 + b.effectiveMonth));
        budget = pastOrActive[pastOrActive.length - 1];
      }
    }
    return budget;
  }, [state.budgetSchedule, selectedPeriodKey]);

  const FILTER_GROUPS = useMemo(() => {
    const budgetTree = activeBudget ? activeBudget.rootGroups : [];
    const expenseTree = budgetTree.filter(g => g.classification === 'expense');

    const groups: { value: BudgetGroup | 'all'; label: string }[] = [{ value: 'all', label: 'Tất cả nhóm' }];
    expenseTree.forEach(g => {
      groups.push({ value: g.groupId, label: g.name });
    });
    return groups;
  }, [activeBudget]);

  const expenseGroupIds = useMemo(() => {
    return FILTER_GROUPS.filter(f => f.value !== 'all').map(f => f.value);
  }, [FILTER_GROUPS]);

  const expenseData = useMemo(() => {
    return analyzeExpense(
      state.resolvedMonthlyDb || [],
      state.lifeEvents,
      selectedPeriodKey,
      expenseGroupIds,
      state.sinkingFunds || [],
      activeBudget
    );
  }, [state.resolvedMonthlyDb, state.lifeEvents, selectedPeriodKey, expenseGroupIds, state.sinkingFunds, activeBudget]);

  const currentSummary = expenseData.summaryByGroup[filter] || { totalBudget: 0, totalActual: 0, totalRegularActual: 0 };
  const currentSeries = expenseData.monthlySeries[filter] || [];

  const percentageSpent = currentSummary.totalBudget > 0
    ? (currentSummary.totalRegularActual / currentSummary.totalBudget) * 100
    : 0;

  const pieData = [
    { name: 'Đã chi tiêu', value: currentSummary.totalRegularActual },
    { name: 'Còn lại', value: Math.max(0, currentSummary.totalBudget - currentSummary.totalRegularActual) },
  ];

  const pieColors = ['#0284c7', '#f59e0b'];

  const currentSeriesWithRemaining = currentSeries.map(s => ({
    ...s,
    remaining: Math.max(0, s.budget - s.actual),
  }));

  const remainingTotal = Math.max(0, currentSummary.totalBudget - currentSummary.totalRegularActual);

  const averageActual = useMemo(() => {
    if (currentSeriesWithRemaining.length === 0) return 0;
    const sum = currentSeriesWithRemaining.reduce((acc, curr) => acc + curr.actual, 0);
    return sum / currentSeriesWithRemaining.length;
  }, [currentSeriesWithRemaining]);

  const seriesWithAlerts = currentSeriesWithRemaining.map(s => ({
    ...s,
    overBudgetAlert: s.actual > s.budget ? s.actual : null,
  }));

  return (
    <div className="space-y-4 tabular-nums">
      {/* Horizontal Scrollable Pill Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {FILTER_GROUPS.map(f => (
          <button
            key={f.value}
            type="button"
            onClick={() => { setFilter(f.value); }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all shrink-0 cursor-pointer ${
              filter === f.value
                ? 'bg-family-accent text-white shadow-2xs'
                : 'bg-white text-family-textMuted hover:text-family-text border border-family-accent/15'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Cumulative Summary Donut Card */}
        <Card className="md:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-sans font-bold text-family-textMuted uppercase tracking-wider flex items-center justify-between">
              <span className="flex items-center gap-1">
                Ngân sách vs Thực tế (Cộng dồn)
                <HelpTooltip text="Theo dõi tỷ lệ sử dụng ngân sách so với hạn mức đã phân bổ trong thời gian quan sát." />
              </span>
              <PieChartIcon className="w-4 h-4 text-family-accent shrink-0" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center text-xs">
                <span className="text-family-textMuted">Ngân sách phân bổ:</span>
                <span className="font-bold text-amber-600">{formatTableMoneyVNDMillion(currentSummary.totalBudget)}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-family-textMuted">Chi thường xuyên:</span>
                <span className="font-bold text-sky-600">{formatTableMoneyVNDMillion(currentSummary.totalRegularActual)}</span>
              </div>
              <div className="flex justify-between items-center text-xs border-t border-dashed border-family-accent/15 pt-1.5 mt-0.5">
                <span className="font-semibold text-family-text">Ngân sách còn lại:</span>
                <span className="font-extrabold text-emerald-600">{formatTableMoneyVNDMillion(remainingTotal)}</span>
              </div>

              <div className="mt-2 h-28 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={28}
                      outerRadius={44}
                      paddingAngle={2}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieData.map((_entry, index) => (
                        <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                      formatter={(value: any) => formatTableMoneyVNDMillion(value as number)}
                      contentStyle={{ borderRadius: '12px', border: '1px solid rgba(120,86,52,0.15)', boxShadow: '0 8px 24px rgba(0,0,0,0.10)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xs font-extrabold text-family-text">
                    {percentageSpent.toFixed(0)}%
                  </span>
                </div>
              </div>

              <div className="text-center text-xs font-bold">
                {percentageSpent > 100 ? (
                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200">
                    Vượt ngân sách {Math.round(percentageSpent - 100)}%
                  </span>
                ) : (
                  <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    Tỷ lệ sử dụng an toàn
                  </span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Monthly Series Trend Chart */}
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-sans font-bold text-family-textMuted uppercase tracking-wider flex items-center gap-1">
              Xu hướng Chi tiêu &amp; Hạn mức Ngân sách
              <HelpTooltip text="Biểu diễn tổng chi tiêu thực tế (cột) so sánh với vùng giới hạn ngân sách (màu cam). Các tháng vượt ngân sách sẽ bị cảnh báo đỏ." />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-56 sm:h-60">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={seriesWithAlerts} margin={{ top: 12, right: 8, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7dfd5" opacity={0.7} />
                  <XAxis dataKey="periodKey" tick={{ fontSize: 10, fill: '#645347' }} tickMargin={8} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(val) => formatAxisMoneyVNDMillion(val).replace(' triệu', 'tr').replace(' tỷ', 'tỷ')} width={44} tick={{ fontSize: 10, fill: '#645347' }} axisLine={false} tickLine={false} />
                  <Legend
                    verticalAlign="bottom"
                    height={28}
                    wrapperStyle={{ fontSize: 11, paddingTop: 8, zIndex: 1 }}
                    iconType="circle"
                  />
                  <Area
                    type="stepAfter"
                    dataKey="budget"
                    name="Vùng Ngân sách"
                    fill="#fed7aa"
                    fillOpacity={0.35}
                    stroke="#f97316"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    activeDot={false}
                  />
                  {averageActual > 0 && (
                    <ReferenceLine
                      y={averageActual}
                      stroke="#9ca3af"
                      strokeDasharray="3 3"
                      label={{ position: 'insideTopLeft', value: 'Trung bình', fill: '#786455', fontSize: 10 }}
                    />
                  )}
                  <Bar dataKey="regularActual" name="Thường xuyên" stackId="a" fill="#38bdf8" maxBarSize={28} />
                  <Bar dataKey="flexibleActual" name="Linh hoạt" stackId="a" fill="#fb7185" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Scatter dataKey="overBudgetAlert" name="Vượt ngân sách" fill="#ef4444" shape="circle" />
                  {/* Render Tooltip LAST with high zIndex so it NEVER collides behind Legend! */}
                  <RechartsTooltip
                    wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                    content={<CustomExpenseTooltip />}
                    cursor={{ fill: 'rgba(217, 119, 6, 0.06)' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
