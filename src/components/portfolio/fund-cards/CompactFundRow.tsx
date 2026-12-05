import React from 'react';
import { ChevronDown, ChevronRight, Edit, Trash2 } from 'lucide-react';
import { Button } from '../../ui/Button';
import type { SinkingFund } from '../../../types/finance';

interface CompactFundRowProps {
  fund: SinkingFund;
  balance: number;
  progress: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onDisburse: () => void;
  formatMoney: (val: number) => string;
  accentColorClass?: string;
}

export const CompactFundRow: React.FC<CompactFundRowProps> = ({
  fund,
  balance,
  progress,
  isExpanded,
  onToggleExpand,
  onEdit,
  onDelete,
  onDisburse,
  formatMoney,
  accentColorClass = 'text-emerald-700',
}) => {
  return (
    <div className="offscreen-row-deferred bg-white border border-stone-200/80 hover:border-family-accent/30 rounded-xl px-3 py-2.5 shadow-2xs transition-all tabular-nums">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
        >
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-family-accent shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-stone-400 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-bold text-xs sm:text-sm text-family-text truncate">{fund.name}</span>
              {fund.fundGroup && (
                <span className="text-[10px] font-bold bg-stone-100 text-stone-600 px-1.5 py-0.5 rounded-md">
                  #{fund.fundGroup}
                </span>
              )}
            </div>
            <div className="text-[10px] text-family-textMuted flex items-center gap-2 mt-0.5">
              <span>{fund.startMonth}/{fund.startYear}</span>
              <span>•</span>
              <span>{fund.interestRateAnnual || 0}%/năm</span>
              {fund.targetAmount > 0 && (
                <>
                  <span>•</span>
                  <span className="font-semibold text-family-accent">{progress.toFixed(0)}%</span>
                </>
              )}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            <div className={`text-xs sm:text-sm font-extrabold ${accentColorClass}`}>
              {formatMoney(balance)}
            </div>
            {fund.targetAmount > 0 && (
              <div className="text-[10px] text-family-textLight">/ {formatMoney(fund.targetAmount)}</div>
            )}
          </div>
          {balance > 0 && (
            <Button
              size="sm"
              onClick={onDisburse}
              className="h-7 px-2.5 text-[11px] rounded-lg hidden sm:inline-flex"
            >
              Rút
            </Button>
          )}
          <button
            type="button"
            onClick={onEdit}
            title="Chỉnh sửa quỹ"
            className="p-1.5 text-stone-400 hover:text-family-accent rounded-lg hover:bg-stone-100 cursor-pointer"
          >
            <Edit className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            title="Xóa quỹ"
            className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {fund.targetAmount > 0 && (
        <div className="mt-2 h-1 w-full bg-stone-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-300"
            style={{ width: `${Math.min(100, progress)}%` }}
          />
        </div>
      )}
    </div>
  );
};
