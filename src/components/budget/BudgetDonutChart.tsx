import React, { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import type { BudgetTreeNode } from '../../types/budget';
import { BUDGET_PILLARS } from '../../constants/pillars';
import { formatTableMoneyVNDMillion } from '../../utils/format';
import {
  computeReportPercent,
  isValidBase,
  resolveActiveNodeAmount,
  sumActiveGroupsAmount,
  treeHasFixedAmounts,
} from '../../utils/budgetAmount';

export interface BudgetDonutChartProps {
  rootGroups: BudgetTreeNode[];
  income?: number;
}

// Bảng màu độ tương phản cao theo từng Nhóm danh mục để dễ phân biệt các lát cắt kề nhau khi nhìn trực quan.
// (Riêng chế độ "4 Trụ cột" luôn giữ nguyên màu chuẩn Đỏ / Xanh dương / Xanh lá / Cam Vàng của BUDGET_PILLARS.)
const DISTINCT_GROUP_PALETTE: string[] = [
  '#ef4444', // Đỏ coral
  '#2563eb', // Xanh dương đậm
  '#f59e0b', // Vàng hổ phách
  '#10b981', // Xanh ngọc lục
  '#8b5cf6', // Tím violet
  '#06b6d4', // Xanh cyan
  '#f97316', // Cam cháy
  '#ec4899', // Hồng cánh sen
  '#84cc16', // Xanh olive sáng
  '#6366f1', // Chàm indigo
];

export const BudgetDonutChart: React.FC<BudgetDonutChartProps> = ({
  rootGroups = [],
  income = 0,
}) => {
  const [breakdownMode, setBreakdownModeState] = useState<'groups' | 'pillars'>(() => {
    try {
      return localStorage.getItem('budget_donut_mode') === 'pillars' ? 'pillars' : 'groups';
    } catch {
      return 'groups';
    }
  });
  const setBreakdownMode = (mode: 'groups' | 'pillars') => {
    setBreakdownModeState(mode);
    try {
      localStorage.setItem('budget_donut_mode', mode);
    } catch {
      /* ignore */
    }
  };
  const safeGroups = Array.isArray(rootGroups) ? rootGroups : [];
  const isFixed = treeHasFixedAmounts(safeGroups);
  const totalFixed = sumActiveGroupsAmount(safeGroups, income);
  const reportBase = isValidBase(income) ? income : totalFixed;

  const getAmt = (g: BudgetTreeNode) =>
    isFixed ? resolveActiveNodeAmount(g, income) : (income * (g.ratioPercent ?? 0)) / 100;
  const getReportRatio = (g: BudgetTreeNode, amt: number) =>
    isFixed ? computeReportPercent(amt, reportBase) : (g.ratioPercent ?? 0);

  const expenseGroups = safeGroups.filter((g) => g.isActive && g.classification === 'expense');
  const savingsGroups = safeGroups.filter(
    (g) => g.isActive && (g.classification === 'savings' || g.classification === ('saving' as any))
  );
  const investmentGroups = safeGroups.filter((g) => g.isActive && g.classification === 'investment');
  const reserveGroups = safeGroups.filter(
    (g) => g.isActive && (g.classification === 'debt_reserve' || !g.classification)
  );

  const buildPillar = (id: string, name: string, color: string, items: BudgetTreeNode[]) => {
    const amount = items.reduce((sum, g) => sum + getAmt(g), 0);
    const value = items.reduce((sum, g) => sum + getReportRatio(g, getAmt(g)), 0);
    return { id, name, value, amount, color };
  };

  const pillarData = [
    buildPillar(BUDGET_PILLARS.expense.id, BUDGET_PILLARS.expense.label, BUDGET_PILLARS.expense.colorHex, expenseGroups),
    buildPillar(BUDGET_PILLARS.savings.id, BUDGET_PILLARS.savings.label, BUDGET_PILLARS.savings.colorHex, savingsGroups),
    buildPillar(BUDGET_PILLARS.investment.id, BUDGET_PILLARS.investment.label, BUDGET_PILLARS.investment.colorHex, investmentGroups),
    buildPillar(BUDGET_PILLARS.debt_reserve.id, BUDGET_PILLARS.debt_reserve.label, BUDGET_PILLARS.debt_reserve.colorHex, reserveGroups),
  ].filter((item) => item.value > 0 || item.amount > 0);

  const groupData = safeGroups
    .map((g) => {
      const amount = getAmt(g);
      const value = getReportRatio(g, amount);
      return { node: g, amount, value };
    })
    .filter(({ node, value, amount }) => node.isActive && (value > 0 || amount > 0))
    .sort((a, b) => (b.amount - a.amount) || (b.value - a.value))
    .map(({ node, amount, value }, idx) => ({
      id: node.id,
      name: node.name,
      value,
      amount,
      color: DISTINCT_GROUP_PALETTE[idx % DISTINCT_GROUP_PALETTE.length],
    }));

  const activeData = breakdownMode === 'groups' && groupData.length > 0 ? groupData : pillarData;

  return (
    <div className="flex flex-col gap-3 w-full tabular-nums">
      <div className="flex items-center justify-end">
        <div className="inline-flex bg-stone-100/90 p-0.5 rounded-lg border border-stone-200/80 text-[10px] font-semibold">
          <button
            type="button"
            onClick={() => setBreakdownMode('groups')}
            className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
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
            className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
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
