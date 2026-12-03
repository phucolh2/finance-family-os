import React from 'react';
import { Edit, Trash2, ShieldAlert } from 'lucide-react';
import { Button } from '../../ui/Button';
import type { FundCardProps } from './types';
import type { FundingSourceId } from '../../../constants/fundingSources';

export const ReservesFundCard: React.FC<FundCardProps> = ({
  fund, balance, progress, isDisbursing,
  currentObservedMonth, currentObservedYear,
  expandedFundId, setExpandedFundId, onEdit, onDelete, onDisburse,
  renderDisburseForm, renderCashflowDetails,
  dynamicSources, FUNDING_SOURCES, formatMoney
}) => {
  const sourceLabel =
    dynamicSources?.find(d => d.id === fund.sourceOfFund)?.label ||
    FUNDING_SOURCES[fund.sourceOfFund as FundingSourceId]?.shortLabel ||
    fund.sourceOfFund;

  return (
    <div className="border border-rose-200/70 rounded-2xl p-5 bg-gradient-to-b from-rose-50/45 via-white to-white hover:border-rose-300/80 hover:shadow-family-sm transition-all relative overflow-hidden group flex flex-col justify-between shadow-2xs tabular-nums">
      <div>
        <div className="flex justify-between items-start gap-3 mb-3.5">
          <div className="min-w-0">
            <h4 className="font-bold text-rose-950 text-lg flex items-center gap-2 flex-wrap">
              <span className="w-7 h-7 rounded-xl bg-rose-100 text-rose-600 inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4 h-4" />
              </span>
              <span className="truncate">{fund.name}</span>
              {fund.fundGroup && (
                <span className="text-[10px] font-bold bg-rose-100/80 text-rose-700 px-2 py-0.5 rounded-full border border-rose-200/80 uppercase tracking-wider">
                  {fund.fundGroup}
                </span>
              )}
            </h4>
          </div>
          <div className="flex gap-1.5 bg-white/80 p-1 rounded-xl border border-rose-100 shrink-0">
            <button
              type="button"
              onClick={onEdit}
              title="Chỉnh sửa quỹ"
              className="p-1.5 rounded-lg text-rose-400 hover:text-rose-700 hover:bg-rose-50 transition-colors opacity-80 sm:opacity-65 group-hover:opacity-100 cursor-pointer"
            >
              <Edit className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              title="Xóa quỹ"
              className="p-1.5 rounded-lg text-rose-400 hover:text-red-600 hover:bg-red-50 transition-colors opacity-80 sm:opacity-65 group-hover:opacity-100 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-2 mb-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="flex flex-col bg-rose-50/45 px-3 py-2 rounded-xl border border-rose-100/80">
            <span className="text-[10px] text-rose-800/65 font-semibold uppercase tracking-wide">Bắt đầu</span>
            <span className="text-xs font-bold text-rose-950 mt-0.5">{fund.startMonth}/{fund.startYear}</span>
          </div>
          <div className="flex flex-col bg-rose-50/45 px-3 py-2 rounded-xl border border-rose-100/80">
            <span className="text-[10px] text-rose-800/65 font-semibold uppercase tracking-wide">Kỳ hạn</span>
            <span className="text-xs font-bold text-rose-950 mt-0.5">{fund.termMonths === 0 ? 'Không kỳ hạn' : `${fund.termMonths} tháng`}</span>
          </div>
          <div className="flex flex-col bg-rose-50/45 px-3 py-2 rounded-xl border border-rose-100/80">
            <span className="text-[10px] text-rose-800/65 font-semibold uppercase tracking-wide">Lãi suất</span>
            <span className="text-xs font-bold text-rose-950 mt-0.5">{fund.interestRateAnnual || 0}%/năm</span>
          </div>
          <div className="flex flex-col bg-rose-50/45 px-3 py-2 rounded-xl border border-rose-100/80">
            <span className="text-[10px] text-rose-800/65 font-semibold uppercase tracking-wide">Nguồn cấp</span>
            <span className="text-xs font-bold text-rose-950 truncate block mt-0.5" title={sourceLabel}>
              {sourceLabel}
            </span>
          </div>
        </div>

        <div className="mt-auto border-t border-rose-100 pt-3.5">
          <div className="flex justify-between items-end gap-3 mb-2">
            <div>
              <p className="text-[11px] font-medium text-rose-800/70 mb-1">Quy mô quỹ dự phòng / Mức an toàn</p>
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="text-2xl font-extrabold text-rose-700">{formatMoney(balance)}</span>
                <span className="text-xs sm:text-sm text-rose-800/60 font-semibold">
                  / {fund.targetAmount > 0 ? formatMoney(fund.targetAmount) : 'Tích lũy mở'}
                </span>
              </div>
            </div>

            {balance > 0 && (
              <Button size="sm" onClick={onDisburse} className="bg-rose-600 text-white hover:bg-rose-700 shadow-sm border-0 font-semibold px-4">
                Sử dụng Quỹ
              </Button>
            )}
          </div>

          {fund.targetAmount > 0 && (
            <div className="mt-3">
              <div className="flex justify-between items-center mb-1.5">
                <span className="text-[10px] font-bold text-rose-700 uppercase">
                  Mức độ bao phủ: {progress.toFixed(1)}%
                </span>
                {(() => {
                  const remaining = fund.targetAmount - balance;
                  if (remaining > 0 && fund.monthlyContribution > 0) {
                    const monthsRemaining = Math.ceil(remaining / fund.monthlyContribution);
                    const currentM = currentObservedMonth;
                    const currentY = currentObservedYear;
                    const estMonth = ((currentM - 1 + monthsRemaining) % 12) + 1;
                    const estYear = currentY + Math.floor((currentM - 1 + monthsRemaining) / 12);
                    return (
                      <span className="text-[10px] text-rose-800/75 font-semibold bg-rose-50 px-2 py-0.5 rounded-md border border-rose-100">
                        Đầy đủ vào: T{estMonth}/{estYear}
                      </span>
                    );
                  }
                  if (remaining <= 0 && fund.targetAmount > 0) {
                    return <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">Bảo vệ tối đa</span>;
                  }
                  return null;
                })()}
              </div>
              <div className="h-2 w-full bg-rose-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-500 rounded-full transition-all duration-500 ease-out"
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>
            </div>
          )}

          <div className="mt-3.5 flex items-center justify-between bg-rose-50/35 px-3 py-2 rounded-xl border border-rose-100/80">
            <div className="text-[11px] text-rose-900/80">
              Vốn ban đầu: <span className="font-bold text-rose-950">{formatMoney(fund.initialDeposit)}</span>
            </div>
            <div className="w-px h-3.5 bg-rose-200" />
            <div className="text-[11px] text-rose-900/80">
              Định kỳ tháng: <span className="font-bold text-rose-700">+{formatMoney(fund.monthlyContribution)}</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => { setExpandedFundId(expandedFundId === fund.id ? null : fund.id); }}
          className="mt-3 text-[11px] text-rose-700 hover:text-rose-800 font-semibold flex items-center justify-center w-full py-2 bg-rose-50/60 hover:bg-rose-100/60 border border-rose-100 rounded-xl transition-colors cursor-pointer"
        >
          {expandedFundId === fund.id ? 'Đóng chi tiết' : 'Kiểm tra chi tiết & Dòng tiền'}
        </button>

        {expandedFundId === fund.id && (
          <div className="mt-2.5">
            {renderCashflowDetails(fund)}
          </div>
        )}

        {isDisbursing && <div className="mt-4">{renderDisburseForm(fund)}</div>}
      </div>
    </div>
  );
};
