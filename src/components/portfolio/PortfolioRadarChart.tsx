import React from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import type { AssetConfig } from '../../types/portfolio';

interface PortfolioRadarChartProps {
  assets: AssetConfig[];
  chartData: { name: string; value: number; balance: number }[];
}

export const PortfolioRadarChart: React.FC<PortfolioRadarChartProps> = ({ assets, chartData }) => {
  const data = assets.map(asset => {
    const actualItem = chartData.find(d => d.name === asset.name);
    const actualEarmarkedItem = chartData.find(d => d.name === `${asset.name} (Chờ pb)`);
    const actualTotal = (actualItem?.value || 0) + (actualEarmarkedItem?.value || 0);

    return {
      subject: asset.name,
      A: Math.round(actualTotal),
      B: asset.targetAllocationPercent || 0,
      fullMark: 100,
    };
  });

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart cx="50%" cy="46%" outerRadius="68%" data={data}>
        <PolarGrid stroke="rgba(120, 86, 52, 0.14)" />
        <PolarAngleAxis dataKey="subject" tick={{ fill: '#6b584b', fontSize: 11, fontWeight: 600 }} />
        <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
        <Radar
          name="Mục tiêu (%)"
          dataKey="B"
          stroke="#947e6e"
          fill="#947e6e"
          fillOpacity={0.15}
          strokeDasharray="3 3"
        />
        <Radar
          name="Thực tế (%)"
          dataKey="A"
          stroke="#2563eb"
          fill="#3b82f6"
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
