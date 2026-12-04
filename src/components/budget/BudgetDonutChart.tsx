import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import type { BudgetTreeNode } from '../../types/budget';
import { BUDGET_PILLARS } from '../../constants/pillars';

export interface BudgetDonutChartProps {
  rootGroups: BudgetTreeNode[];
}

export const BudgetDonutChart: React.FC<BudgetDonutChartProps> = ({ rootGroups = [] }) => {
  const safeGroups = Array.isArray(rootGroups) ? rootGroups : [];
  const data = [
    {
      name: BUDGET_PILLARS.expense.label,
      key: BUDGET_PILLARS.expense.id,
      value: safeGroups
        .filter(g => g.isActive && g.classification === 'expense')
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
    },
    {
      name: BUDGET_PILLARS.savings.label,
      key: BUDGET_PILLARS.savings.id,
      value: safeGroups
        .filter(g => g.isActive && (g.classification === 'savings' || g.classification === ('saving' as any)))
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
    },
    {
      name: BUDGET_PILLARS.investment.label,
      key: BUDGET_PILLARS.investment.id,
      value: safeGroups
        .filter(g => g.isActive && g.classification === 'investment')
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
    },
    {
      name: BUDGET_PILLARS.debt_reserve.label,
      key: BUDGET_PILLARS.debt_reserve.id,
      value: safeGroups
        .filter(g => g.isActive && (g.classification === 'debt_reserve' || !g.classification))
        .reduce((sum, g) => sum + (g.ratioPercent ?? 0), 0),
    }
  ].filter(item => item.value > 0);

  const getFillColor = (key: string) => {
    if (key === BUDGET_PILLARS.expense.id) return BUDGET_PILLARS.expense.colorHex;
    if (key === BUDGET_PILLARS.savings.id) return BUDGET_PILLARS.savings.colorHex;
    if (key === BUDGET_PILLARS.investment.id) return BUDGET_PILLARS.investment.colorHex;
    if (key === BUDGET_PILLARS.debt_reserve.id) return BUDGET_PILLARS.debt_reserve.colorHex;
    return '#9ca3af';
  };

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="46%"
          innerRadius={56}
          outerRadius={84}
          paddingAngle={3}
          dataKey="value"
          stroke="#ffffff"
          strokeWidth={2}
        >
          {data.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={getFillColor(entry.key)} />
          ))}
        </Pie>
        <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px', zIndex: 1 }} />
        <Tooltip
          wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
          formatter={(value: any, name: any) => [`${Number(value).toFixed(2)}%`, name]}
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
  );
};
