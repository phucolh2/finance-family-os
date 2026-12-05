import React, { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import type { BudgetTreeNode } from '../../types/budget';
import { BUDGET_PILLARS } from '../../constants/pillars';
import { formatTableMoneyVNDMillion } from '../../utils/format';

export interface BudgetDonutChartProps {
  rootGroups: BudgetTreeNode[];
  income?: number;
}

const GROUP_PALETTE: Record<string, string[]> = {
  expense: ['#ef4444', '#f97316', '#fb7185', '#e11d48'],
  savings: ['#10b981', '#14b8a6', '#22c55e'],
  investment: ['#3b82f6', '#6366f1', '#0ea5e9'],
  debt_reserve: ['#f59e0b', '#d97706', '#eab308'],
};

export const BudgetDonutChart: React.FC<BudgetDonutChartProps> = ({
  rootGroups = [],
  income = 0,
}) => {
  const [breakdownMode, setBreakdownMode] = useState<'groups' | 'pillars'>('groups');
  const safeGroups = Array.isArray(rootGroups) ? rootGroups : [];

  const getPillarColor = (classification?: string) => {
    if (classification === 'expense') return BUDGET_PILLARS.expense.colorHex;
    if (classification === 'savings' || classification === ('saving' as any)) {
      return BUDGET_PILLARS.savings.colorHex;
    }
    if (classification === 'investment') return BUDGET_PILLARS.investment.colorHex;
    return BUDGET_PILLARS.debt_reserve.colorHex;
  };

  const pillarData = [
    {
      id: BUDGET_PILLARS.expense.id,
      name: BUDGET_PILLARS.expense.label,
      value: safeGroups
        .filter((g) => g.isActive && g.classification === 'expense')
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
      color: BUDGET_PILLARS.expense.colorHex,
    },
    {
      id: BUDGET_PILLARS.savings.id,
      name: BUDGET_PILLARS.savings.label,
      value: safeGroups
        .filter(
          (g) =>
            g.isActive &&
            (g.classification === 'savings' || g.classification === ('saving' as any))
        )
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
      color: BUDGET_PILLARS.savings.colorHex,
    },
    {
      id: BUDGET_PILLARS.investment.id,
      name: BUDGET_PILLARS.investment.label,
      value: safeGroups
        .filter((g) => g.isActive && g.classification === 'investment')
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
      color: BUDGET_PILLARS.investment.colorHex,
    },
    {
      id: BUDGET_PILLARS.debt_reserve.id,
      name: BUDGET_PILLARS.debt_reserve.label,
      value: safeGroups
        .filter((g) => g.isActive && (g.classification === 'debt_reserve' || !g.classification))
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
      color: BUDGET_PILLARS.debt_reserve.colorHex,
    },
  ]
    .filter((item) => item.value > 0)
    .map((item) => ({
      ...item,
      amount: (income * item.value) / 100,
    }));

  const classCounters: Record<string, number> = {};
  const groupData = safeGroups
    .filter((g) => g.isActive && (g.ratioPercent ?? 0) > 0)
    .map((g) => {
      const cls =
        g.classification === ('saving' as any)
          ? 'savings'
          : g.classification || 'debt_reserve';
      const idx = classCounters[cls] || 0;
      classCounters[cls] = idx + 1;
      const palette = GROUP_PALETTE[cls] || [getPillarColor(cls)];
      return {
        id: g.id,
        name: g.name,
        value: g.ratioPercent ?? 0,
        amount: (income * (g.ratioPercent ?? 0)) / 100,
        color: palette[idx % palette.length],
      };
    })
    .sort((a, b) => b.value - a.value);

  const activeData = breakdownMode === 'groups' && groupData.length > 0 ? groupData : pillarData;

  return (
    <div className="flex flex-col gap-3 w-full tabular-nums">
      <div className="flex items-center justify-end">
        <div className="inline-flex bg-stone-100/90 p-0.5 rounded-lg border border-stone-200/80 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setBreakdownMode('groups')}
            className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
              breakdownMode === 'groups'
                ? 'bg-white text-family-accent shadow-2xs font-bold'
                : 'text-family-textMuted hover:text-family-text'
            }`}
          >
            Nhóm danh mục
          </button>
          <button
            type="button"
            onClick={() => setBreakdownMode('pillars')}
            className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
              breakdownMode === 'pillars'
                ? 'bg-white text-family-accent shadow-2xs font-bold'
                : 'text-family-textMuted hover:text-family-text'
            }`}
          >
            4 Trụ cột
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="w-[170px] h-[170px] shrink-0">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={activeData}
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={76}
                paddingAngle={2.5}
                dataKey="value"
                stroke="#ffffff"
                strokeWidth={2}
              >
                {activeData.map((entry, index) => (
                  <Cell key={`cell-${entry.id || index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                formatter={(value: any, name: any, props: any) => [
                  income > 0
                    ? `${Number(value).toFixed(1)}% · ${formatTableMoneyVNDMillion(props?.payload?.amount || 0)}`
                    : `${Number(value).toFixed(1)}%`,
                  name,
                ]}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '1px solid rgba(120, 86, 52, 0.16)',
                  borderRadius: '14px',
                  boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
                  padding: '8px 12px',
                }}
                itemStyle={{ color: '#261d16', fontWeight: 700, fontSize: '12px' }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Detailed Legend with % and VND Million amount */}
        <div className="w-full flex-1 space-y-1.5 max-h-[190px] overflow-y-auto pr-1">
          {activeData.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/80 border border-stone-200/70 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="font-semibold text-family-text truncate" title={item.name}>
                  {item.name}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                <span className="text-[11px] font-bold text-family-textMuted">
                  {item.value.toFixed(1)}%
                </span>
                {income > 0 && (
                  <span className="text-xs font-extrabold text-family-accent">
                    {formatTableMoneyVNDMillion(item.amount)}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
