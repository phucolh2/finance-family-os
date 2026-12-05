import React from 'react';
import { TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { formatMoneyVNDMillion } from '../../utils/format';

export interface MoMDeltaBadgeProps {
  current: number;
  previous: number | null;
  prevLabel?: string;
  formatKind?: 'money' | 'percent' | 'points';
  polarity?: 'higher_good' | 'lower_good' | 'neutral';
  className?: string;
  emptyLabel?: string;
}

/**
 * Compact Month-over-Month comparison pill for KPI cards.
 * Uses directional icons + sign alongside color for accessibility (WCAG 1.4.1)
 * and follows project currency units (`triệu` / `tỷ`).
 */
export const MoMDeltaBadge: React.FC<MoMDeltaBadgeProps> = ({
  current,
  previous,
  prevLabel,
  formatKind = 'money',
  polarity = 'higher_good',
  className = '',
  emptyLabel = 'Tháng đầu tiên',
}) => {
  if (previous === null || !Number.isFinite(previous)) {
    return (
      <div
        className={`inline-flex items-center gap-1 text-[10px] font-medium text-family-textLight ${className}`}
      >
        <Minus className="w-2.5 h-2.5 shrink-0 opacity-60" />
        <span>{emptyLabel}</span>
      </div>
    );
  }

  const diff = current - previous;
  const epsilon = formatKind === 'money' ? 0.005 : formatKind === 'points' ? 0.5 : 0.05;
  const compareTarget = prevLabel ? prevLabel : 'tháng trước';

  if (Math.abs(diff) < epsilon) {
    return (
      <div
        title={`Bằng mức ${compareTarget}`}
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-stone-100/80 border border-stone-200/70 text-[10px] font-medium text-family-textMuted tabular-nums ${className}`}
      >
        <Minus className="w-2.5 h-2.5 shrink-0" />
        <span>Bằng {compareTarget}</span>
      </div>
    );
  }

  const isUp = diff > 0;
  const absDiff = Math.abs(diff);

  let valueStr = '';
  if (formatKind === 'money') {
    valueStr = formatMoneyVNDMillion(absDiff, { mode: 'auto', decimals: 2 });
  } else if (formatKind === 'percent') {
    const clean = absDiff.toFixed(1).replace(/\.0$/, '');
    valueStr = `${clean}%`;
  } else {
    valueStr = `${Math.round(absDiff)} điểm`;
  }

  const signPrefix = isUp ? '+' : '-';
  const pctChange =
    Math.abs(previous) > 1e-6 && formatKind === 'money'
      ? ` (${isUp ? '+' : '-'}${((absDiff / Math.abs(previous)) * 100).toFixed(1).replace(/\.0$/, '')}%)`
      : '';

  const prevFormatted =
    formatKind === 'money'
      ? formatMoneyVNDMillion(previous, { mode: 'auto', decimals: 2 })
      : formatKind === 'percent'
        ? `${previous.toFixed(1).replace(/\.0$/, '')}%`
        : `${Math.round(previous)} điểm`;

  let toneClasses = 'bg-slate-100/90 border-slate-200 text-slate-700';
  if (polarity === 'higher_good') {
    toneClasses = isUp
      ? 'bg-emerald-50/90 border-emerald-200/80 text-emerald-700'
      : 'bg-rose-50/90 border-rose-200/80 text-rose-600';
  } else if (polarity === 'lower_good') {
    toneClasses = isUp
      ? 'bg-rose-50/90 border-rose-200/80 text-rose-600'
      : 'bg-emerald-50/90 border-emerald-200/80 text-emerald-700';
  }

  const Icon = isUp ? TrendingUp : TrendingDown;

  return (
    <div
      title={`${compareTarget}: ${prevFormatted} → Chênh lệch ${signPrefix}${valueStr}${pctChange}`}
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] font-bold leading-tight tabular-nums max-w-full ${toneClasses} ${className}`}
    >
      <Icon className="w-2.5 h-2.5 shrink-0" />
      <span className="truncate">
        {signPrefix}
        {valueStr}
        <span className="font-medium opacity-80"> vs {compareTarget}</span>
      </span>
    </div>
  );
};
