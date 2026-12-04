import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { ChevronDown, ChevronRight, Info } from 'lucide-react';
import { formatTableMoneyVNDMillion } from '../../utils/format';
import { HelpTooltip } from '../ui/HelpTooltip';
import { useLiquidityBreakdown } from '../../hooks/useLiquidityBreakdown';

interface LiquidityBreakdownTableProps {
  mode?: 'monthly' | 'cumulative';
}

export const LiquidityBreakdownTable: React.FC<LiquidityBreakdownTableProps> = ({ mode = 'monthly' }) => {
  const {
    liquidityBreakdownData,
    totalBudgetSum,
    totalActualSum,
    totalDeductedSum,
    totalTrackASum,
    totalOneTimeExpenseSum,
    totalOneTimeIncomeSum,
    totalTrackBSum,
    totalRemainingSum,
    totalRawRemainingSum,
    selectedPeriodKey,
  } = useLiquidityBreakdown(mode);

  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({});
  const [activeDetailId, setActiveDetailId] = useState<string | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (tableRef.current && !tableRef.current.contains(event.target as Node)) {
        setActiveDetailId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => { document.removeEventListener('mousedown', handleClickOutside); };
  }, []);

  const toggleExpand = (id: string) => {
    setExpandedNodes(prev => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  if (liquidityBreakdownData.length === 0) return null;

  const periodLabel = selectedPeriodKey
    ? `${selectedPeriodKey.split('-')[1]}/${selectedPeriodKey.split('-')[0]}`
    : 'hiện tại';

  return (
    <Card className="tabular-nums">
      <CardHeader className="pb-2.5">
        <CardTitle className="text-xs sm:text-sm font-sans font-bold text-family-text uppercase tracking-wider flex items-center gap-1.5 flex-wrap">
          {mode === 'monthly' ? (
            <>
              <span>Cấu trúc Tiền dư sinh hoạt (Tháng {periodLabel})</span>
              <HelpTooltip text="Bảng này phân tách ngân sách và thực chi của RIÊNG tháng đang chọn. Số liệu không cộng dồn từ các tháng trước." />
            </>
          ) : (
            <>
              <span>Cấu trúc Tiền dư sinh hoạt Lũy Kế (Đến Tháng {periodLabel})</span>
              <HelpTooltip text="Bảng này hiển thị ngân sách và thực chi LŨY KẾ (cộng dồn) từ đầu dự án cho đến tháng đang chọn." />
            </>
          )}
        </CardTitle>
      </CardHeader>

      <CardContent>
        {/* 1. MOBILE SMART ACCORDION CARDS (< md) — Zero Squished Columns! */}
        <div className="md:hidden space-y-2.5">
          {liquidityBreakdownData.map((group: any) => {
            const isExpanded = !!expandedNodes[group.id];
            const hasChildren = group.children && group.children.length > 0;
            const spentTotal = group.totalActual + Math.abs(group.trackA || 0);
            const usagePct = group.totalBudget > 0 ? Math.min(100, (spentTotal / group.totalBudget) * 100) : 0;
            const isPositive = group.remaining >= -0.005;
            const cleanRemaining = Math.abs(group.remaining) < 0.005 ? 0 : group.remaining;

            return (
              <div
                key={group.id}
                className="rounded-xl border border-family-accent/15 bg-[#fcfaf7] overflow-hidden"
              >
                <div
                  onClick={() => { if (hasChildren) toggleExpand(group.id); }}
                  className={`p-3 space-y-2 ${hasChildren ? 'cursor-pointer active:bg-family-bgDark/40' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {hasChildren && (
                        isExpanded
                          ? <ChevronDown className="w-4 h-4 text-family-textMuted shrink-0" />
                          : <ChevronRight className="w-4 h-4 text-family-textMuted shrink-0" />
                      )}
                      <span className="font-bold text-xs text-family-text truncate">{group.name}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-xs font-extrabold shrink-0 border ${
                      isPositive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                        : 'bg-red-50 text-red-600 border-red-200/70'
                    }`}>
                      {cleanRemaining > 0 ? '+' : ''}{formatTableMoneyVNDMillion(cleanRemaining)}
                    </span>
                  </div>

                  {group.totalBudget > 0 && (
                    <div className="h-1.5 w-full bg-family-bgDark rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          !isPositive ? 'bg-red-500' : usagePct >= 85 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${usagePct}%` }}
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5 pt-0.5 text-[11px]">
                    <div className="bg-white px-2 py-1 rounded-lg border border-family-accent/10">
                      <span className="text-[9px] text-family-textLight uppercase block">Ngân sách</span>
                      <span className="font-bold text-family-text">{formatTableMoneyVNDMillion(group.totalBudget)}</span>
                    </div>
                    <div className="bg-white px-2 py-1 rounded-lg border border-family-accent/10">
                      <span className="text-[9px] text-family-textLight uppercase block">Thực chi</span>
                      <span className="font-bold text-sky-700">{formatTableMoneyVNDMillion(group.totalActual)}</span>
                    </div>
                    <div className="bg-white px-2 py-1 rounded-lg border border-family-accent/10">
                      <span className="text-[9px] text-family-textLight uppercase block">NS còn lại</span>
                      <span className="font-bold text-family-accent">{formatTableMoneyVNDMillion(group.rawRemaining)}</span>
                    </div>
                  </div>

                  {/* Extra Cashflow Badges if Non-Zero */}
                  {(Math.abs(group.trackA) > 0 || group.oneTimeExpense > 0 || Math.abs(group.trackB) > 0 || group.oneTimeIncome > 0 || group.deducted > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {Math.abs(group.trackA) > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-orange-50 text-orange-700 border border-orange-200/70 font-semibold">
                          Linh hoạt NS: -{formatTableMoneyVNDMillion(Math.abs(group.trackA))}
                        </span>
                      )}
                      {group.oneTimeExpense > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-red-50 text-red-600 border border-red-200/70 font-semibold">
                          Trừ tức thì: -{formatTableMoneyVNDMillion(group.oneTimeExpense)}
                        </span>
                      )}
                      {Math.abs(group.trackB) > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-rose-50 text-rose-600 border border-rose-200/70 font-semibold">
                          Định kỳ quỹ: -{formatTableMoneyVNDMillion(Math.abs(group.trackB))}
                        </span>
                      )}
                      {group.oneTimeIncome > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-semibold">
                          Tiền vào: +{formatTableMoneyVNDMillion(group.oneTimeIncome)}
                        </span>
                      )}
                      {group.deducted > 0 && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200/70 font-semibold">
                          Tiền ra: -{formatTableMoneyVNDMillion(group.deducted)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Expanded Sub-items on Mobile */}
                {isExpanded && hasChildren && (
                  <div className="border-t border-family-accent/10 bg-white divide-y divide-family-accent/8 px-3 py-1">
                    {group.children.map((child: any) => {
                      const cleanChildRem = Math.abs(child.remaining) < 0.005 ? 0 : child.remaining;
                      return (
                        <div key={child.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-family-text truncate">{child.name}</div>
                            <div className="text-[10px] text-family-textMuted">
                              PB: {formatTableMoneyVNDMillion(child.totalBudget)} • TC: {formatTableMoneyVNDMillion(child.totalActual)}
                            </div>
                          </div>
                          <span className={`font-bold shrink-0 ${cleanChildRem >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                            {cleanChildRem > 0 ? '+' : ''}{formatTableMoneyVNDMillion(cleanChildRem)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {/* Mobile Total Summary Card */}
          <div className="rounded-xl bg-gradient-to-r from-amber-50/90 to-white border border-family-accent/25 p-3 shadow-2xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-family-text uppercase tracking-wider">
                Tổng cộng ({mode === 'monthly' ? 'Biến động' : 'Số dư'})
              </span>
              <span className={`text-sm font-extrabold ${totalRemainingSum >= -0.005 ? 'text-emerald-700' : 'text-red-600'}`}>
                {totalRemainingSum > 0.005 ? '+' : ''}{formatTableMoneyVNDMillion(Math.abs(totalRemainingSum) < 0.005 ? 0 : totalRemainingSum)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div>
                <span className="text-[9px] text-family-textMuted uppercase block">Tổng NS</span>
                <span className="font-bold text-family-text">{formatTableMoneyVNDMillion(totalBudgetSum)}</span>
              </div>
              <div>
                <span className="text-[9px] text-family-textMuted uppercase block">Tổng TC</span>
                <span className="font-bold text-family-text">{formatTableMoneyVNDMillion(totalActualSum)}</span>
              </div>
              <div className="text-right">
                <span className="text-[9px] text-family-textMuted uppercase block">NS còn lại</span>
                <span className="font-bold text-family-accent">{formatTableMoneyVNDMillion(totalRawRemainingSum)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. DESKTOP FULL LEDGER TABLE (md+) */}
        <div className="hidden md:block overflow-x-auto rounded-xl border border-family-accent/12 shadow-2xs" ref={tableRef}>
          <table className="w-full text-left text-xs lg:text-sm border-collapse">
            <thead>
              <tr className="border-b border-family-accent/15 text-family-textMuted font-bold bg-family-bgDark/45">
                <th className="p-3 w-[24%]" rowSpan={2}>Nhóm / Hạng mục</th>
                <th className="p-3 text-right whitespace-nowrap" rowSpan={2}>Ngân sách</th>
                <th className="p-2 text-center border-b border-family-accent/15 border-l border-white/60 bg-slate-50/60" colSpan={2}>Chi tiêu thường xuyên</th>
                <th className="p-3 text-right border-l border-white/60 bg-blue-50/35 whitespace-nowrap" rowSpan={2}>NS còn lại</th>
                <th className="p-2 text-center border-b border-family-accent/15 border-l border-white/60 bg-orange-50/35" colSpan={2}>Chi tiêu linh hoạt</th>
                <th className="p-2 text-center border-b border-family-accent/15 border-l border-white/60 bg-emerald-50/35" colSpan={3}>Dòng tiền Quỹ &amp; Số dư</th>
              </tr>
              <tr className="border-b border-family-accent/15 text-family-textMuted font-bold bg-family-bgDark/20 text-[11px] whitespace-nowrap">
                <th className="p-2 text-right border-l border-white/60 text-stone-600 font-semibold bg-slate-50/60">Thường xuyên</th>
                <th className="p-2 text-right text-orange-700 font-semibold bg-slate-50/60">Linh hoạt</th>
                <th className="p-2 text-right border-l border-white/60 text-red-600 font-semibold bg-orange-50/35">Trừ tức thì</th>
                <th className="p-2 text-right text-red-700 font-semibold bg-orange-50/35">Trừ định kỳ</th>
                <th className="p-2 text-right text-emerald-700 border-l border-white/60 font-semibold bg-emerald-50/35">Tiền vào</th>
                <th className="p-2 text-right text-orange-600 font-semibold bg-emerald-50/35">Tiền ra</th>
                <th className="p-2 text-right text-emerald-700 font-semibold bg-emerald-50/35 border-l border-white/60">
                  <div className="flex items-center justify-end gap-1">
                    {mode === 'monthly' ? 'Biến động' : 'Số dư'}
                    <HelpTooltip
                      position="bottom-right"
                      text={
                        mode === 'monthly'
                          ? 'Công thức: Ngân sách còn lại + [Trừ quỹ tức thì] + [Trừ quỹ định kì] + [Tiền vào] + [Tiền ra].'
                          : 'Số dư thực tế của Quỹ tính đến hiện tại = Ngân sách còn lại lũy kế + Tổng [Trừ quỹ linh hoạt] + Tổng [Tiền vào/ra].'
                      }
                    />
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {liquidityBreakdownData.map((group: any) => {
                const isExpanded = expandedNodes[group.id];
                const hasChildren = group.children && group.children.length > 0;
                const cleanGroupRem = Math.abs(group.remaining) < 0.005 ? 0 : group.remaining;

                return (
                  <React.Fragment key={group.id}>
                    <tr
                      className={`border-b border-family-accent/8 hover:bg-family-accent/4 transition-colors ${hasChildren ? 'cursor-pointer' : ''}`}
                      onClick={() => { if (hasChildren) toggleExpand(group.id); }}
                    >
                      <td className="p-3 font-bold text-family-text flex items-center gap-2">
                        {hasChildren ? (
                          <span className="text-family-textMuted">
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </span>
                        ) : (
                          <span className="w-4 h-4 inline-block" />
                        )}
                        {group.name}
                      </td>
                      <td className="p-3 text-right text-family-textMuted font-semibold whitespace-nowrap">
                        {formatTableMoneyVNDMillion(group.totalBudget)}
                      </td>
                      <td className="p-3 text-right text-family-textMuted font-semibold border-l border-family-accent/5 bg-slate-50/50 whitespace-nowrap">
                        {formatTableMoneyVNDMillion(group.totalActual)}
                      </td>
                      <td
                        className="p-3 text-right text-orange-600 font-semibold bg-slate-50/50 relative border-l border-family-accent/5 whitespace-nowrap"
                        onClick={(e) => {
                          if (group.flexibleEvents.some((evt: any) => evt.type === 'trackA')) {
                            e.stopPropagation();
                            setActiveDetailId(activeDetailId === group.id + '-A' ? null : group.id + '-A');
                          }
                        }}
                      >
                        {Math.abs(group.trackA) > 0 ? (
                          <div className="flex items-center justify-end gap-1 cursor-pointer">
                            {formatTableMoneyVNDMillion(Math.abs(group.trackA))}
                            {group.flexibleEvents.some((evt: any) => evt.type === 'trackA') && <Info className="w-3.5 h-3.5 opacity-80" />}
                          </div>
                        ) : '-'}
                        {activeDetailId === group.id + '-A' && group.flexibleEvents.some((evt: any) => evt.type === 'trackA') && (
                          <div className="absolute top-full right-0 mt-1 w-64 bg-white rounded-xl shadow-family-md border border-family-accent/15 z-50 text-left p-3" onClick={(e) => { e.stopPropagation(); }}>
                            <div className="text-[10px] font-bold text-family-textMuted uppercase tracking-wider mb-2 border-b border-family-accent/10 pb-1.5 flex items-center gap-1.5">
                              <Info className="w-3 h-3" /> Chi tiết Linh hoạt
                            </div>
                            <div className="space-y-2 whitespace-normal">
                              {group.flexibleEvents.filter((evt: any) => evt.type === 'trackA').map((evt: any, idx: number) => (
                                <div key={idx} className="flex justify-between items-start text-xs gap-3">
                                  <span className="text-family-text font-medium leading-tight">{evt.name}</span>
                                  <span className="text-orange-600 font-bold shrink-0">{formatTableMoneyVNDMillion(Math.abs(evt.impact))}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-semibold border-l border-family-accent/5 bg-blue-50/30 whitespace-nowrap">
                        {formatTableMoneyVNDMillion(group.rawRemaining)}
                      </td>
                      <td
                        className="p-3 text-right text-red-500 font-semibold bg-orange-50/30 relative border-l border-family-accent/5 whitespace-nowrap"
                        onClick={(e) => {
                          if (group.flexibleEvents.some((evt: any) => evt.type === 'oneTime' && evt.impact < 0)) {
                            e.stopPropagation();
                            setActiveDetailId(activeDetailId === group.id + '-1' ? null : group.id + '-1');
                          }
                        }}
                      >
                        {group.oneTimeExpense > 0 ? (
                          <div className="flex items-center justify-end gap-1 cursor-pointer">
                            -{formatTableMoneyVNDMillion(group.oneTimeExpense)}
                            {group.flexibleEvents.some((evt: any) => evt.type === 'oneTime' && evt.impact < 0) && <Info className="w-3.5 h-3.5 opacity-80" />}
                          </div>
                        ) : '-'}
                        {activeDetailId === group.id + '-1' && group.flexibleEvents.some((evt: any) => evt.type === 'oneTime' && evt.impact < 0) && (
                          <div className="absolute top-full right-0 mt-1 w-64 bg-white rounded-xl shadow-family-md border border-family-accent/15 z-50 text-left p-3" onClick={(e) => { e.stopPropagation(); }}>
                            <div className="text-[10px] font-bold text-family-textMuted uppercase tracking-wider mb-2 border-b border-family-accent/10 pb-1.5 flex items-center gap-1.5">
                              <Info className="w-3 h-3" /> Chi tiết Tức thì
                            </div>
                            <div className="space-y-2 whitespace-normal">
                              {group.flexibleEvents.filter((evt: any) => evt.type === 'oneTime' && evt.impact < 0).map((evt: any, idx: number) => (
                                <div key={idx} className="flex justify-between items-start text-xs gap-3">
                                  <span className="text-family-text font-medium leading-tight">{evt.name}</span>
                                  <span className="text-red-600 font-bold shrink-0">-{formatTableMoneyVNDMillion(Math.abs(evt.impact))}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                      <td
                        className="p-3 text-right text-red-600 font-semibold bg-orange-50/30 relative border-l border-family-accent/5 whitespace-nowrap"
                        onClick={(e) => {
                          if (group.flexibleEvents.some((evt: any) => evt.type === 'trackB')) {
                            e.stopPropagation();
                            setActiveDetailId(activeDetailId === group.id + '-B' ? null : group.id + '-B');
                          }
                        }}
                      >
                        {Math.abs(group.trackB) > 0 ? (
                          <div className="flex items-center justify-end gap-1 cursor-pointer">
                            -{formatTableMoneyVNDMillion(Math.abs(group.trackB))}
                            {group.flexibleEvents.some((evt: any) => evt.type === 'trackB') && <Info className="w-3.5 h-3.5 opacity-80" />}
                          </div>
                        ) : '-'}
                        {activeDetailId === group.id + '-B' && group.flexibleEvents.some((evt: any) => evt.type === 'trackB') && (
                          <div className="absolute top-full right-0 mt-1 w-64 bg-white rounded-xl shadow-family-md border border-family-accent/15 z-50 text-left p-3" onClick={(e) => { e.stopPropagation(); }}>
                            <div className="text-[10px] font-bold text-family-textMuted uppercase tracking-wider mb-2 border-b border-family-accent/10 pb-1.5 flex items-center gap-1.5">
                              <Info className="w-3 h-3" /> Chi tiết Trừ quỹ định kỳ
                            </div>
                            <div className="space-y-2 whitespace-normal">
                              {group.flexibleEvents.filter((evt: any) => evt.type === 'trackB').map((evt: any, idx: number) => (
                                <div key={idx} className="flex justify-between items-start text-xs gap-3">
                                  <span className="text-family-text font-medium leading-tight">{evt.name}</span>
                                  <span className="text-red-600 font-bold shrink-0">-{formatTableMoneyVNDMillion(Math.abs(evt.impact))}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right text-emerald-600 font-semibold bg-emerald-50/30 border-l border-family-accent/5 whitespace-nowrap">
                        {group.oneTimeIncome > 0 ? `+${formatTableMoneyVNDMillion(group.oneTimeIncome)}` : '-'}
                      </td>
                      <td className="p-3 text-right text-orange-500 font-semibold bg-emerald-50/30 border-l border-family-accent/5 whitespace-nowrap">
                        {group.deducted > 0 ? `-${formatTableMoneyVNDMillion(group.deducted)}` : '-'}
                      </td>
                      <td className={`p-3 text-right font-bold border-l border-family-accent/5 whitespace-nowrap ${cleanGroupRem >= 0 ? 'text-emerald-700 bg-emerald-50/50' : 'text-red-600 bg-red-50/50'}`}>
                        {cleanGroupRem > 0 ? '+' : ''}{formatTableMoneyVNDMillion(cleanGroupRem)}
                      </td>
                    </tr>

                    {isExpanded && hasChildren && group.children.map((child: any) => {
                      const cleanChildRem = Math.abs(child.remaining) < 0.005 ? 0 : child.remaining;
                      return (
                        <tr key={child.id} className="border-b border-family-accent/5 bg-family-bgDark/10 hover:bg-family-bgDark/20 transition-colors text-xs whitespace-nowrap">
                          <td className="p-2.5 pl-10 text-family-text flex items-center gap-2 whitespace-normal">
                            <div className="w-1.5 h-1.5 rounded-full bg-family-accent/40 shrink-0" />
                            {child.name}
                          </td>
                          <td className="p-2.5 text-right text-family-textMuted">{formatTableMoneyVNDMillion(child.totalBudget)}</td>
                          <td className="p-2.5 text-right text-family-textMuted border-l border-family-accent/5 bg-slate-50/50">{formatTableMoneyVNDMillion(child.totalActual)}</td>
                          <td className="p-2.5 text-right text-orange-500 bg-slate-50/50 border-l border-family-accent/5">{Math.abs(child.trackA) > 0 ? formatTableMoneyVNDMillion(Math.abs(child.trackA)) : '-'}</td>
                          <td className="p-2.5 text-right font-semibold border-l border-family-accent/5 text-family-text bg-blue-50/30">{formatTableMoneyVNDMillion(child.rawRemaining)}</td>
                          <td className="p-2.5 text-right text-red-500 border-l border-family-accent/5 bg-orange-50/30">{child.oneTimeExpense > 0 ? `-${formatTableMoneyVNDMillion(child.oneTimeExpense)}` : '-'}</td>
                          <td className="p-2.5 text-right text-red-500 bg-orange-50/30 border-l border-family-accent/5">{Math.abs(child.trackB) > 0 ? `-${formatTableMoneyVNDMillion(Math.abs(child.trackB))}` : '-'}</td>
                          <td className="p-2.5 text-right text-emerald-600 border-l border-family-accent/5 bg-emerald-50/30">{child.oneTimeIncome > 0 ? `+${formatTableMoneyVNDMillion(child.oneTimeIncome)}` : '-'}</td>
                          <td className="p-2.5 text-right text-orange-500 border-l border-family-accent/5 bg-emerald-50/30">{child.deducted > 0 ? `-${formatTableMoneyVNDMillion(child.deducted)}` : '-'}</td>
                          <td className={`p-2.5 text-right font-semibold border-l border-family-accent/5 ${cleanChildRem >= 0 ? 'text-emerald-700 bg-emerald-50/50' : 'text-red-600 bg-red-50/50'}`}>
                            {cleanChildRem > 0 ? '+' : ''}{formatTableMoneyVNDMillion(cleanChildRem)}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}

              <tr className="bg-family-accent/8 font-bold text-xs lg:text-sm border-t-2 border-family-accent/20 whitespace-nowrap">
                <td className="p-3.5 text-family-text uppercase tracking-wider">Tổng cộng</td>
                <td className="p-3.5 text-right text-family-text">{formatTableMoneyVNDMillion(totalBudgetSum)}</td>
                <td className="p-3.5 text-right text-family-text border-l border-family-accent/5 bg-slate-50/50">{formatTableMoneyVNDMillion(totalActualSum)}</td>
                <td className="p-3.5 text-right text-orange-600 bg-slate-50/50">{formatTableMoneyVNDMillion(Math.abs(totalTrackASum))}</td>
                <td className="p-3.5 text-right text-family-text border-l border-family-accent/5 bg-blue-50/30">{formatTableMoneyVNDMillion(totalRawRemainingSum)}</td>
                <td className="p-3.5 text-right text-red-500 border-l border-family-accent/5 bg-orange-50/30">-{formatTableMoneyVNDMillion(Math.abs(totalOneTimeExpenseSum))}</td>
                <td className="p-3.5 text-right text-red-600 bg-orange-50/30 border-l border-family-accent/5">-{formatTableMoneyVNDMillion(Math.abs(totalTrackBSum))}</td>
                <td className="p-3.5 text-right text-emerald-600 border-l border-family-accent/5 bg-emerald-50/30">+{formatTableMoneyVNDMillion(totalOneTimeIncomeSum)}</td>
                <td className="p-3.5 text-right text-orange-500 border-l border-family-accent/5 bg-emerald-50/30">-{formatTableMoneyVNDMillion(totalDeductedSum)}</td>
                <td className={`p-3.5 text-right border-l border-family-accent/5 ${totalRemainingSum >= -0.005 ? 'text-emerald-700 bg-emerald-50/50' : 'text-red-600 bg-red-50/50'}`}>
                  {totalRemainingSum > 0.005 ? '+' : ''}{formatTableMoneyVNDMillion(Math.abs(totalRemainingSum) < 0.005 ? 0 : totalRemainingSum)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};
