import React from 'react';
import { Award, Heart, Sparkles } from 'lucide-react';
import type { MonthlyDigestMetrics } from '../../utils/monthlyDigest';
import {
  formatKpiMoneyVNDMillion,
  formatTableMoneyVNDMillion,
  formatPercent,
} from '../../utils/format';

interface CoupleDigestPosterProps {
  id?: string;
  husbandName: string;
  wifeName: string;
  senderRole: 'husband' | 'wife';
  digest: MonthlyDigestMetrics;
  note?: string;
  hideNetWorth?: boolean;
}

/**
 * Thẻ Tóm Tắt Vợ Chồng gọn đẹp tỷ lệ ~4:5 tối ưu để gửi Messenger (đọc rõ trên điện thoại).
 * Sử dụng màu HEX/solid clean để html2canvas render sắc nét tuyệt đối, hiển thị đủ 4 Trụ cột ngân sách.
 */
export const CoupleDigestPoster: React.FC<CoupleDigestPosterProps> = ({
  id = 'couple-digest-poster-capture',
  husbandName,
  wifeName,
  senderRole,
  digest,
  note,
  hideNetWorth = false,
}) => {
  const senderLabel =
    senderRole === 'husband' ? husbandName || 'Chồng' : wifeName || 'Vợ';
  const healthBadgeColor =
    digest.healthScore >= 80
      ? '#059669'
      : digest.healthScore >= 65
        ? '#2563eb'
        : digest.healthScore >= 50
          ? '#d97706'
          : '#e11d48';

  const healthLabel =
    digest.healthScore >= 80
      ? 'Xuất sắc'
      : digest.healthScore >= 65
        ? 'Ổn định'
        : digest.healthScore >= 50
          ? 'Cần chú ý'
          : 'Báo động';

  const expenseRatioOfBudget =
    digest.budgetExpenseTarget > 0
      ? Math.round((digest.totalActualExpense / digest.budgetExpenseTarget) * 100)
      : null;

  const maxPillarValue = Math.max(
    1,
    ...digest.pillarsData.map((p) => Math.max(p.budget, p.actual))
  );

  return (
    <div
      id={id}
      style={{
        backgroundColor: '#fffaf2',
        backgroundImage: 'linear-gradient(165deg, #fff5e6 0%, #ffffff 42%, #fdf2f8 100%)',
      }}
      className="w-full max-w-[420px] mx-auto rounded-3xl border border-[#e6d5bf] shadow-md overflow-hidden text-[#1f1712] tabular-nums"
    >
      {/* Top Banner Header */}
      <div
        style={{
          backgroundColor: '#b45309',
          backgroundImage: 'linear-gradient(125deg, #9a3412 0%, #d97706 58%, #e11d48 100%)',
        }}
        className="px-5 pt-5 pb-4 text-white"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-white/20 text-white">
            <Sparkles className="w-3 h-3" />
            Finance Family OS
          </span>
          <span className="text-[11px] font-bold bg-black/20 px-2.5 py-0.5 rounded-full">
            Kỳ T{digest.currentMonth}/{digest.currentYear}
          </span>
        </div>

        <h2 className="text-xl font-serif font-bold leading-snug">
          Tổng Kết Tài Chính Gia Đình
        </h2>
        <p className="text-xs text-amber-50 font-medium mt-0.5">
          Tổ ấm {husbandName || 'Chồng'} &amp; {wifeName || 'Vợ'}
        </p>
      </div>

      {/* Body */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Loving Note Bubble */}
        {note && note.trim() !== '' && (
          <div
            style={{ backgroundColor: '#fff1f2', borderColor: '#fecdd3' }}
            className="rounded-2xl border px-3.5 py-2.5 flex items-start gap-2"
          >
            <Heart className="w-4 h-4 text-[#e11d48] fill-[#e11d48] shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed text-[#881337]">
              <span className="font-bold">{senderLabel} nhắn: </span>
              <span>“{note.trim()}”</span>
            </div>
          </div>
        )}

        {/* 2x2 Executive KPI Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            style={{ backgroundColor: '#ffffff', borderColor: '#e5e7eb' }}
            className="rounded-2xl border border-l-4 border-l-[#10b981] p-3 shadow-2xs"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#645347]">
              Tổng Thu Nhập
            </div>
            <div className="text-base font-extrabold text-[#047857] mt-1">
              {formatKpiMoneyVNDMillion(digest.totalIncome)}
            </div>
          </div>

          <div
            style={{ backgroundColor: '#ffffff', borderColor: '#e5e7eb' }}
            className="rounded-2xl border border-l-4 border-l-[#f43f5e] p-3 shadow-2xs"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#645347]">
                Chi Tiêu Thực
              </span>
              {expenseRatioOfBudget !== null && (
                <span
                  style={{
                    backgroundColor: expenseRatioOfBudget <= 100 ? '#ecfdf5' : '#fff1f2',
                    color: expenseRatioOfBudget <= 100 ? '#047857' : '#be123c',
                  }}
                  className="text-[9px] font-extrabold px-1.5 py-0.5 rounded"
                >
                  {expenseRatioOfBudget}% ĐM
                </span>
              )}
            </div>
            <div className="text-base font-extrabold text-[#be123c] mt-1">
              {formatKpiMoneyVNDMillion(digest.totalActualExpense)}
            </div>
          </div>

          <div
            style={{ backgroundColor: '#ffffff', borderColor: '#e5e7eb' }}
            className="rounded-2xl border border-l-4 border-l-[#3b82f6] p-3 shadow-2xs"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#645347]">
              Thặng Dư Ròng
            </div>
            <div
              className="text-base font-extrabold mt-1"
              style={{ color: digest.cashflowSurplus >= 0 ? '#1d4ed8' : '#be123c' }}
            >
              {digest.cashflowSurplus > 0 ? '+' : ''}
              {formatKpiMoneyVNDMillion(digest.cashflowSurplus)}
            </div>
          </div>

          <div
            style={{ backgroundColor: '#ffffff', borderColor: '#e5e7eb' }}
            className="rounded-2xl border border-l-4 border-l-[#0d9488] p-3 shadow-2xs"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#645347]">
              Tỷ Lệ Tích Lũy
            </div>
            <div className="text-base font-extrabold text-[#0f766e] mt-1">
              {formatPercent(digest.savingsRate)}
            </div>
          </div>
        </div>

        {/* 4 Pillars Budget Progress */}
        <div
          style={{ backgroundColor: '#ffffff', borderColor: '#ebe0d0' }}
          className="rounded-2xl border p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#1f1712]">
              4 Trụ Cột Ngân Sách
            </span>
            <span className="text-[10px] font-medium text-[#786455]">Thực tế / Định mức</span>
          </div>

          <div className="space-y-2">
            {digest.pillarsData.map((pillar) => {
              const barPct = Math.min(100, Math.round((pillar.actual / maxPillarValue) * 100));
              return (
                <div key={pillar.classification} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[#1f1712] flex items-center gap-1.5">
                      <span
                        className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pillar.color }}
                      />
                      {pillar.name}
                    </span>
                    <span className="font-bold text-[#1f1712]">
                      {formatTableMoneyVNDMillion(pillar.actual)}
                      <span className="font-normal text-[#786455]">
                        {' '}
                        / {formatTableMoneyVNDMillion(pillar.budget)}
                      </span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ backgroundColor: '#f3ede3' }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.max(4, barPct)}%`, backgroundColor: pillar.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Health Score + Net Worth Strip */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}
            className="rounded-2xl border px-3 py-2.5 flex items-center gap-2"
          >
            <Award className="w-5 h-5 shrink-0" style={{ color: healthBadgeColor }} />
            <div>
              <div className="text-[10px] font-bold uppercase text-[#64748b]">Sức khỏe</div>
              <div className="text-xs font-extrabold" style={{ color: healthBadgeColor }}>
                {digest.healthScore}/100 · {healthLabel}
              </div>
            </div>
          </div>

          <div
            style={{ backgroundColor: '#eef2ff', borderColor: '#c7d2fe' }}
            className="rounded-2xl border px-3 py-2.5"
          >
            <div className="text-[10px] font-bold uppercase text-[#4338ca]">Tài sản ròng</div>
            <div className="text-xs font-extrabold text-[#312e81] mt-0.5">
              {hideNetWorth ? '••••• (Đã che)' : formatKpiMoneyVNDMillion(digest.netWorth)}
            </div>
          </div>
        </div>

        {/* Footer Watermark */}
        <div className="pt-1 border-t border-[#efe4d4] flex items-center justify-between text-[10px] text-[#786455]">
          <span>Đồng bộ hai vợ chồng</span>
          <span className="font-semibold text-[#b45309]">finance-family-os.web.app</span>
        </div>
      </div>
    </div>
  );
};
