import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { formatTableMoneyVNDMillion } from '../../utils/format';

interface IncomeAreaChartProps {
  data: any[];
  yearTicks: number[];
}

export const IncomePassiveActiveChart: React.FC<IncomeAreaChartProps> = ({ data, yearTicks }) => {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 15, right: 20, left: 0, bottom: 5 }}>
        <defs>
          <linearGradient id="colorPassive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10b981" stopOpacity={0.55} />
            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="colorActive" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.55} />
            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120, 86, 52, 0.08)" />
        <XAxis dataKey="year" ticks={yearTicks} stroke="#6b584b" fontSize={11} axisLine={false} tickLine={false} />
        <YAxis stroke="#947e6e" fontSize={11} tickFormatter={(v) => `${v}M`} axisLine={false} tickLine={false} />
        <Legend verticalAlign="top" height={34} iconType="circle" wrapperStyle={{ fontSize: 11, zIndex: 1 }} />
        <Area type="monotone" name="Chủ động" dataKey="activeIncome" stackId="1" stroke="#3b82f6" strokeWidth={2} fillOpacity={1} fill="url(#colorActive)" />
        <Area type="monotone" name="Thụ động" dataKey="passiveIncome" stackId="1" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#colorPassive)" />
        <Tooltip
          wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
          formatter={(val: any, name: any) => [formatTableMoneyVNDMillion(Number(val)), name]}
          labelFormatter={(label, items) => (items[0]?.payload ? items[0].payload.dateStr : label)}
          contentStyle={{
            backgroundColor: '#ffffff',
            border: '1px solid rgba(120, 86, 52, 0.16)',
            borderRadius: '14px',
            boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
          }}
          itemStyle={{ color: '#261d16', fontSize: 11, fontWeight: 600 }}
          labelStyle={{ color: '#6b584b', fontWeight: 'bold', fontSize: 11, marginBottom: 4 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};

export const IncomeCumulativeChart: React.FC<IncomeAreaChartProps> = ({ data, yearTicks }) => {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 15, right: 20, left: 0, bottom: 5 }}>
        <defs>
          <linearGradient id="colorCum" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#d97706" stopOpacity={0.55} />
            <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120, 86, 52, 0.08)" />
        <XAxis dataKey="year" ticks={yearTicks} stroke="#6b584b" fontSize={11} axisLine={false} tickLine={false} />
        <YAxis stroke="#947e6e" fontSize={11} tickFormatter={(v) => `${v}M`} axisLine={false} tickLine={false} />
        <Legend verticalAlign="top" height={34} iconType="circle" wrapperStyle={{ fontSize: 11, zIndex: 1 }} />
        <Area type="monotone" name="Lũy kế trọn đời" dataKey="cumulativeIncome" stroke="#d97706" strokeWidth={2.5} fillOpacity={1} fill="url(#colorCum)" />
        <Tooltip
          wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
          formatter={(val: any, name: any) => [formatTableMoneyVNDMillion(Number(val)), name]}
          labelFormatter={(label, items) => (items[0]?.payload ? items[0].payload.dateStr : label)}
          contentStyle={{
            backgroundColor: '#ffffff',
            border: '1px solid rgba(120, 86, 52, 0.16)',
            borderRadius: '14px',
            boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
          }}
          itemStyle={{ color: '#261d16', fontSize: 11, fontWeight: 600 }}
          labelStyle={{ color: '#6b584b', fontWeight: 'bold', fontSize: 11, marginBottom: 4 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
};
