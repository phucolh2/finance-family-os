import React from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import type { BudgetTreeNode } from '../../types/budget';
import {
  computeReportPercent,
  isValidBase,
  resolveActiveNodeAmount,
  sumActiveGroupsAmount,
  treeHasFixedAmounts,
} from '../../utils/budgetAmount';

interface BudgetRadarChartProps {
  rootGroups: BudgetTreeNode[];
  income?: number;
}

export const BudgetRadarChart: React.FC<BudgetRadarChartProps> = ({ rootGroups = [], income = 0 }) => {
  const safeGroups = Array.isArray(rootGroups) ? rootGroups : [];
  const isFixed = treeHasFixedAmounts(safeGroups);
  const totalFixed = sumActiveGroupsAmount(safeGroups, income);
  const reportBase = isValidBase(income) ? income : totalFixed;

  const getReportRatio = (g: BudgetTreeNode) =>
    isFixed
      ? computeReportPercent(resolveActiveNodeAmount(g, income), reportBase)
      : (g.ratioPercent ?? 0);

  const expenseActual = safeGroups
    .filter(g => g.isActive && g.classification === 'expense')
    .reduce((sum, g) => sum + getReportRatio(g), 0);

  const savingsActual = safeGroups
    .filter(g => g.isActive && (g.classification === 'savings' || g.classification === ('saving' as any)))
    .reduce((sum, g) => sum + getReportRatio(g), 0);

  const investmentActual = safeGroups
    .filter(g => g.isActive && g.classification === 'investment')
    .reduce((sum, g) => sum + getReportRatio(g), 0);

  const data = [
    {
      subject: 'Chi phí (Needs)',
      A: Math.round(expenseActual),
      B: 50,
      fullMark: 100,
    },
    {
      subject: 'Tiết kiệm (Savings)',
      A: Math.round(savingsActual),
      B: 20,
      fullMark: 100,
    },
    {
      subject: 'Đầu tư (Invest)',
      A: Math.round(investmentActual),
      B: 30,
      fullMark: 100,
    }
  ];

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart cx="50%" cy="46%" outerRadius="68%" data={data}>
        <PolarGrid stroke="rgba(120, 86, 52, 0.14)" />
        <PolarAngleAxis dataKey="subject" tick={{ fill: '#6b584b', fontSize: 11, fontWeight: 600 }} />
        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
        <Radar
          name="Chuẩn 50/30/20"
          dataKey="B"
          stroke="#947e6e"
          fill="#947e6e"
          fillOpacity={0.15}
          strokeDasharray="3 3"
        />
        <Radar
          name="Thực tế của bạn"
          dataKey="A"
          stroke="#d97706"
          fill="#f59e0b"
          fillOpacity={0.35}
          strokeWidth={2}
        />
        <Legend iconType="circle" wrapperStyle={{ fontSize: '11px', paddingTop: '8px', zIndex: 1 }} />
        <Tooltip
          wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
          formatter={(value: any, name: any) => [`${value}%`, name]}
          contentStyle={{
            backgroundColor: '#ffffff',
            border: '1px solid rgba(120, 86, 52, 0.16)',
            borderRadius: '14px',
            boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
            fontSize: '12px',
          }}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
};
