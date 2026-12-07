import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Calculator,
  X,
  Copy,
  Check,
  Delete,
  History,
  Percent,
  Coins,
  RotateCcw,
} from 'lucide-react';
import { PortalOverlay } from '../ui/Modal';
import { HelpTooltip } from '../ui/HelpTooltip';
import { useAppContext } from '../../context/AppContext';
import { copyTextToClipboard } from '../../utils/messengerShare';
import {
  evaluateCalcExpression,
  type CalcInputUnit,
} from '../../utils/quickCalc';
import { formatTableMoneyVNDMillion } from '../../utils/format';
import { roundMillion, roundRatio, parseNonNegativeDecimal } from '../../utils/budgetAmount';

interface CalcHistoryEntry {
  id: string;
  expr: string;
  unit: CalcInputUnit;
  millionValue: number;
  copyText: string;
}

const HISTORY_STORAGE_KEY = 'family_quick_calc_history';
const MAX_HISTORY = 8;

function loadCalcHistory(): CalcHistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY) : [];
  } catch {
    return [];
  }
}

function saveCalcHistory(entries: CalcHistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_HISTORY)));
  } catch {
    // ignore storage errors
  }
}

interface QuickCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickCalculatorModal: React.FC<QuickCalculatorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { state, selectedPeriodKey } = useAppContext();
  const [activeTab, setActiveTab] = useState<'calc' | 'percent' | 'asset'>('calc');
  const [expr, setExpr] = useState<string>('');
  const [inputUnit, setInputUnit] = useState<CalcInputUnit>('million');
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => loadCalcHistory());
  const [copyStatus, setCopyStatus] = useState<{ label: string; token: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Tab 2 states (% of observation period income / budget)
  const [customBaseMillion, setCustomBaseMillion] = useState<string>('');
  const [percentInput, setPercentInput] = useState<string>('10');
  const [portionMillionInput, setPortionMillionInput] = useState<string>('5');

  // Tab 3 states (Asset / Interest quick converter)
  const [qtyInput, setQtyInput] = useState<string>('10');
  const [unitPriceMillion, setUnitPriceMillion] = useState<string>('8.5');
  const [ratePrincipal, setRatePrincipal] = useState<string>('100');
  const [rateAnnual, setRateAnnual] = useState<string>(() =>
    String(state.assumptions?.savingsInterestRateAnnual ?? 5.5)
  );
  const [rateMonths, setRateMonths] = useState<string>('6');

  const resolvedPeriodKey = useMemo(() => {
    if (selectedPeriodKey && state.resolvedMonthlyDbMap?.[selectedPeriodKey]) {
      return selectedPeriodKey;
    }
    const keys = Object.keys(state.resolvedMonthlyDbMap || {});
    return keys[0] || selectedPeriodKey || '';
  }, [selectedPeriodKey, state.resolvedMonthlyDbMap]);

  const activeDbRecord = resolvedPeriodKey
    ? state.resolvedMonthlyDbMap?.[resolvedPeriodKey]
    : undefined;
  const fallbackIncome = state.incomeSchedule?.[0]?.incomeMonthly ?? 0;
  const periodIncome = activeDbRecord?.income ?? fallbackIncome;

  const evalResult = useMemo(
    () => evaluateCalcExpression(expr, inputUnit),
    [expr, inputUnit]
  );

  useEffect(() => {
    if (isOpen && activeTab === 'calc') {
      const t = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => {
        window.clearTimeout(t);
      };
    }
    return undefined;
  }, [isOpen, activeTab]);

  const handleCopyValue = async (text: string, label: string) => {
    const ok = await copyTextToClipboard(text);
    const token = Date.now();
    if (ok) {
      setCopyStatus({ label: `Đã copy ${label}: ${text}`, token });
    } else {
      setCopyStatus({ label: `Hãy bôi đen & Ctrl+C: ${text}`, token });
    }
    window.setTimeout(() => {
      setCopyStatus((prev) => (prev && prev.token === token ? null : prev));
    }, 2600);
  };

  const pushToHistory = () => {
    if (!evalResult.ok || !expr.trim()) return;
    const entry: CalcHistoryEntry = {
      id: `calc_${Date.now()}`,
      expr: expr.trim(),
      unit: inputUnit,
      millionValue: evalResult.millionValue,
      copyText: evalResult.numericCopyText,
    };
    const next = [entry, ...history.filter((h) => h.expr !== entry.expr || h.unit !== entry.unit)].slice(
      0,
      MAX_HISTORY
    );
    setHistory(next);
    saveCalcHistory(next);
  };

  const handleApplyTransform = (transform: (currentMillion: number, currentExpr: string) => string) => {
    if (evalResult.ok) {
      const next = transform(evalResult.millionValue, expr);
      setExpr(next);
    }
  };

  const handleKeyPressCalc = (keyVal: string) => {
    if (keyVal === 'AC') {
      setExpr('');
      return;
    }
    if (keyVal === 'DEL') {
      setExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (keyVal === '=') {
      pushToHistory();
      if (evalResult.ok) {
        setExpr(evalResult.numericCopyText);
        setInputUnit('million');
      }
      return;
    }
    setExpr((prev) => prev + keyVal);
  };

  const effectiveBaseMillion =
    customBaseMillion.trim() !== ''
      ? parseNonNegativeDecimal(customBaseMillion)
      : periodIncome;

  const pctVal = parseNonNegativeDecimal(percentInput);
  const pctToMillion = roundMillion((effectiveBaseMillion * pctVal) / 100);
  const portionVal = parseNonNegativeDecimal(portionMillionInput);
  const portionPercent =
    effectiveBaseMillion > 0 ? roundRatio((portionVal / effectiveBaseMillion) * 100) : 0;

  const assetQty = parseNonNegativeDecimal(qtyInput);
  const assetPrice = parseNonNegativeDecimal(unitPriceMillion);
  const assetTotalMillion = roundMillion(assetQty * assetPrice);

  const pVal = parseNonNegativeDecimal(ratePrincipal);
  const rVal = parseNonNegativeDecimal(rateAnnual);
  const mVal = parseNonNegativeDecimal(rateMonths);
  const interestMillion = roundMillion(pVal * (rVal / 100 / 12) * mVal);

  const incomeSharePercent =
    evalResult.ok && periodIncome > 0
      ? roundRatio((evalResult.millionValue / periodIncome) * 100)
      : null;

  return (
    <PortalOverlay
      isOpen={isOpen}
      onClose={onClose}
      backdropClassName="bg-black/45 backdrop-blur-[2px]"
      containerClassName="flex items-end sm:items-center justify-center sm:p-4"
    >
      {({ panelAnimClass }) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Máy tính Nhanh Thông minh"
          className={`relative z-10 w-full sm:max-w-lg max-h-[90dvh] sm:max-h-[88vh] bg-[#faf7f2] rounded-t-3xl sm:rounded-3xl border border-family-accent/20 shadow-family-md flex flex-col overflow-hidden tabular-nums ${panelAnimClass}`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-4 sm:px-5 py-3 border-b border-stone-200/80 bg-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Calculator className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-serif font-bold text-family-text flex items-center gap-1.5 truncate">
                  <span>Máy tính Nhanh</span>
                  <HelpTooltip text="Gõ biểu thức có đơn vị (VD: 450k + 320k, (1.2tr + 350k)/2, 100 + 10%) rồi bấm Copy số để dán trực tiếp (Ctrl+V) vào mọi ô nhập liệu trong app. Hỗ trợ phím tắt Alt+C." />
                </h3>
                <p className="text-[10px] sm:text-[11px] text-family-textMuted truncate">
                  Quy đổi tự động về Triệu VND (3 số lẻ) · Copy & Paste 1 chạm
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng máy tính nhanh"
              className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Feature Mode Tabs */}
          <div className="px-4 pt-2.5 pb-2 bg-white/80 border-b border-stone-200/70 shrink-0">
            <div className="grid grid-cols-3 gap-1.5 bg-stone-100 p-1 rounded-xl border border-stone-200/70 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('calc')}
                className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'calc'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Calculator className="w-3.5 h-3.5 shrink-0" />
                <span>Tính & Copy</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('percent')}
                className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'percent'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Percent className="w-3.5 h-3.5 shrink-0" />
                <span>% Thu nhập</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('asset')}
                className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'asset'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>Vàng · Lãi</span>
              </button>
            </div>
          </div>

          {/* Live Copy Status Toast (always accessible via aria-live) */}
          <div role="status" aria-live="polite" className="px-4 pt-2 shrink-0 min-h-[22px]">
            {copyStatus && (
              <div className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-2xs animate-fade-in">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{copyStatus.label}</span>
              </div>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 pb-4 pt-1 space-y-3">
            {activeTab === 'calc' && (
              <>
                {/* Input Unit Scale for bare numbers */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-family-textMuted">
                    Số nhập không kèm chữ là:
                  </span>
                  <div className="inline-flex bg-white p-0.5 rounded-xl border border-stone-200 text-[11px] font-bold">
                    {[
                      { id: 'million' as CalcInputUnit, label: 'Triệu' },
                      { id: 'thousand' as CalcInputUnit, label: 'Ngàn (k)' },
                      { id: 'vnd' as CalcInputUnit, label: 'VNĐ' },
                    ].map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setInputUnit(u.id)}
                        className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          inputUnit === u.id
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'text-family-textMuted hover:text-family-text'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expression Display & Live Result Box */}
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/90 shadow-2xs space-y-2">
                  <input
                    ref={inputRef}
                    type="text"
                    aria-label="Biểu thức tính toán"
                    value={expr}
                    onChange={(e) => setExpr(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        pushToHistory();
                      }
                    }}
                    placeholder={
                      inputUnit === 'million'
                        ? 'VD: 450k + 320k hoặc (1.5 + 0.35) / 2'
                        : inputUnit === 'thousand'
                          ? 'VD: 450 + 320 hoặc (450 + 320) / 2'
                          : 'VD: 450000 + 320000'
                    }
                    className="w-full text-right text-sm sm:text-base font-mono font-semibold text-family-text bg-stone-50/70 rounded-xl px-3 py-2 border border-stone-200/70 focus:outline-none focus:border-emerald-500 focus:bg-white"
                  />

                  <div className="flex items-end justify-between gap-2 pt-1">
                    <div className="text-left">
                      {evalResult.ok ? (
                        <>
                          <div className="text-[11px] text-family-textMuted font-medium">
                            = {evalResult.vndValue.toLocaleString('en-US')} đ
                          </div>
                          {incomeSharePercent !== null && (
                            <div className="text-[11px] font-bold text-indigo-700 mt-0.5">
                              ≈ {incomeSharePercent}% thu nhập ({resolvedPeriodKey})
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="text-[11px] text-amber-700 font-medium">
                          {expr.trim() ? evalResult.error : 'Gõ phép tính hoặc bấm phím bên dưới'}
                        </div>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-family-textLight block">
                        Kết quả (Triệu VND)
                      </span>
                      <span
                        data-testid="calc-million-result"
                        className="text-xl sm:text-2xl font-extrabold text-emerald-700"
                      >
                        {evalResult.ok ? formatTableMoneyVNDMillion(evalResult.millionValue) : '0 triệu'}
                      </span>
                    </div>
                  </div>

                  {/* Primary Copy-Paste Strip */}
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyValue(evalResult.numericCopyText, 'số Triệu');
                      }}
                      className="col-span-2 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98]"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>Copy số ({evalResult.numericCopyText})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyValue(
                          formatTableMoneyVNDMillion(evalResult.millionValue),
                          'chữ chuẩn'
                        );
                      }}
                      className="py-2 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                      title="Copy kèm đơn vị triệu / tỷ để dán tin nhắn"
                    >
                      <Copy className="w-3 h-3 shrink-0" />
                      <span>Copy chữ</span>
                    </button>
                  </div>
                </div>

                {/* Smart Quick Operations for Family Finance */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyTransform((v) => `${roundMillion(v / 2)}`)
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-rose-800 text-[11px] font-bold cursor-pointer"
                  >
                    ÷ 2 Vợ/Chồng
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyTransform((v) => `${roundMillion(v / 12)}`)
                    }
                    className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200/80 text-sky-800 text-[11px] font-bold cursor-pointer"
                  >
                    ÷ 12 Tháng
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyTransform((v) => `${roundMillion(v * 12)}`)
                    }
                    className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200/80 text-amber-800 text-[11px] font-bold cursor-pointer"
                  >
                    × 12 Năm
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleApplyTransform((v) => `${roundMillion(v * 1.1)}`)
                    }
                    className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-800 text-[11px] font-bold cursor-pointer"
                  >
                    +10% VAT
                  </button>
                </div>

                {/* Compact Tactile Keypad */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'AC', val: 'AC', cls: 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100' },
                    { label: '(', val: '(', cls: 'bg-stone-100 text-family-text border-stone-200 hover:bg-stone-200' },
                    { label: ')', val: ')', cls: 'bg-stone-100 text-family-text border-stone-200 hover:bg-stone-200' },
                    { label: '⌫', val: 'DEL', cls: 'bg-stone-100 text-family-text border-stone-200 hover:bg-stone-200' },
                    { label: '7', val: '7' },
                    { label: '8', val: '8' },
                    { label: '9', val: '9' },
                    { label: '÷', val: ' / ', cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-extrabold' },
                    { label: '4', val: '4' },
                    { label: '5', val: '5' },
                    { label: '6', val: '6' },
                    { label: '×', val: ' * ', cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-extrabold' },
                    { label: '1', val: '1' },
                    { label: '2', val: '2' },
                    { label: '3', val: '3' },
                    { label: '−', val: ' - ', cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-extrabold' },
                    { label: '0', val: '0' },
                    { label: '.', val: '.' },
                    { label: '%', val: '%' },
                    { label: '+', val: ' + ', cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 font-extrabold' },
                    { label: 'k (×10⁻³)', val: 'k', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[11px]' },
                    { label: 'tr (triệu)', val: 'tr', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-[11px]' },
                    { label: '= Lưu', val: '=', cls: 'col-span-2 bg-family-accent text-white border-family-accent hover:opacity-95' },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => handleKeyPressCalc(btn.val)}
                      className={`h-9 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center transition cursor-pointer active:scale-95 ${
                        btn.cls || 'bg-white border-stone-200/90 text-family-text hover:bg-stone-50'
                      }`}
                    >
                      {btn.val === 'DEL' ? <Delete className="w-4 h-4" /> : btn.label}
                    </button>
                  ))}
                </div>

                {/* Calculation History */}
                {history.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-family-textMuted">
                      <span className="flex items-center gap-1">
                        <History className="w-3.5 h-3.5" /> Lịch sử vừa tính
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHistory([]);
                          saveCalcHistory([]);
                        }}
                        className="text-[10px] text-stone-400 hover:text-red-600 flex items-center gap-0.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Xóa
                      </button>
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
                      {history.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-stone-200/70 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setExpr(item.expr);
                              setInputUnit(item.unit);
                            }}
                            className="text-left text-family-textMuted hover:text-family-text truncate flex-1 font-mono cursor-pointer"
                          >
                            {item.expr} = <strong className="text-family-text">{formatTableMoneyVNDMillion(item.millionValue)}</strong>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleCopyValue(item.copyText, 'từ lịch sử');
                            }}
                            className="px-2 py-0.5 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold shrink-0 cursor-pointer"
                          >
                            Copy {item.copyText}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'percent' && (
              <div className="space-y-3">
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-family-text flex items-center gap-1.5">
                      Gốc tính toán (Mặc định: Thu nhập {resolvedPeriodKey || 'tháng'})
                      <HelpTooltip text="Lấy tự động Thu nhập tháng quan sát từ hệ thống (chỉ đọc) hoặc nhập số tùy ý để tính nhanh tỷ lệ % phân bổ ngân sách rồi Copy sang Cây Ngân Sách." />
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={customBaseMillion}
                      onChange={(e) => setCustomBaseMillion(e.target.value)}
                      placeholder={`Mặc định: ${roundMillion(periodIncome)} triệu`}
                      className="flex-1 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs font-bold text-family-text focus:outline-none focus:border-emerald-500"
                    />
                    {customBaseMillion && (
                      <button
                        type="button"
                        onClick={() => setCustomBaseMillion('')}
                        className="px-2.5 py-2 rounded-xl bg-stone-100 text-xs font-semibold text-family-textMuted cursor-pointer"
                      >
                        Dùng thu nhập
                      </button>
                    )}
                  </div>
                </div>

                {/* Calculator 2A: % -> Triệu */}
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/80 space-y-2">
                  <span className="text-xs font-bold text-family-text block">
                    1. Từ % Ngân sách → Số tiền (triệu)
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="any"
                      value={percentInput}
                      onChange={(e) => setPercentInput(e.target.value)}
                      className="w-24 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                    />
                    <span className="text-xs font-bold text-family-textMuted">% của {formatTableMoneyVNDMillion(effectiveBaseMillion)} =</span>
                    <strong className="text-sm font-extrabold text-emerald-700 ml-auto">
                      {formatTableMoneyVNDMillion(pctToMillion)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(pctToMillion), 'số tiền');
                    }}
                    className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy số ({pctToMillion})
                  </button>
                </div>

                {/* Calculator 2B: Triệu -> % */}
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/80 space-y-2">
                  <span className="text-xs font-bold text-family-text block">
                    2. Từ Số tiền (triệu) → Chiếm bao nhiêu %
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={portionMillionInput}
                      onChange={(e) => setPortionMillionInput(e.target.value)}
                      className="w-24 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                    />
                    <span className="text-xs font-bold text-family-textMuted">triệu / {formatTableMoneyVNDMillion(effectiveBaseMillion)} =</span>
                    <strong className="text-sm font-extrabold text-indigo-700 ml-auto">
                      {portionPercent}%
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(portionPercent), 'tỷ lệ %');
                    }}
                    className="w-full py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy tỷ lệ % ({portionPercent})
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'asset' && (
              <div className="space-y-3">
                {/* Asset Quantity * Unit Price */}
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
                  <span className="text-xs font-bold text-family-text flex items-center gap-1.5">
                    1. Tính tổng vốn Vàng / USD / Cổ phiếu
                    <HelpTooltip text="Nhập số lượng (chỉ Vàng, USD, cổ phiếu) và đơn giá theo triệu để tính tổng vốn 3 số lẻ rồi Copy dán sang Danh mục Đầu tư." />
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Số lượng
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={qtyInput}
                        onChange={(e) => setQtyInput(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Đơn giá (triệu/đơn vị)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={unitPriceMillion}
                        onChange={(e) => setUnitPriceMillion(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-family-textMuted">Thành tiền:</span>
                    <strong className="text-base font-extrabold text-amber-700">
                      {formatTableMoneyVNDMillion(assetTotalMillion)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(assetTotalMillion), 'tổng vốn');
                    }}
                    className="w-full py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy tổng vốn ({assetTotalMillion})
                  </button>
                </div>

                {/* Quick Deposit Interest Preview */}
                <div className="p-3.5 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
                  <span className="text-xs font-bold text-family-text flex items-center gap-1.5">
                    2. Ước tính nhanh Lãi Sổ Tiết Kiệm
                    <HelpTooltip text="Tính nhanh tiền lãi nhận được khi gửi sổ tiết kiệm hoặc Quỹ tích lũy mục tiêu theo kỳ hạn." />
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Gốc (triệu)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={ratePrincipal}
                        onChange={(e) => setRatePrincipal(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Lãi %/năm
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={rateAnnual}
                        onChange={(e) => setRateAnnual(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Số tháng
                      </label>
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={rateMonths}
                        onChange={(e) => setRateMonths(e.target.value)}
                        className="w-full bg-stone-50 border border-stone-200 rounded-xl px-2 py-2 text-xs font-bold text-right focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-family-textMuted">
                      Tổng gốc + lãi: <strong>{formatTableMoneyVNDMillion(roundMillion(pVal + interestMillion))}</strong>
                    </span>
                    <strong className="text-emerald-700">+{formatTableMoneyVNDMillion(interestMillion)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(interestMillion), 'tiền lãi');
                    }}
                    className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy tiền lãi ({interestMillion})
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </PortalOverlay>
  );
};

export const QuickCalculatorHeaderButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  // Phím tắt Alt+C mở/đóng nhanh Máy tính ở mọi màn hình
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <>
      <button
        type="button"
        data-capture-ignore="true"
        onClick={() => setIsOpen(true)}
        className="group inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/80 text-emerald-900 btn-spring cursor-pointer active:scale-95 shadow-2xs"
        title="Máy tính nhanh thông minh & Copy kết quả (Alt+C)"
        aria-label="Mở máy tính nhanh"
      >
        <Calculator className="w-3.5 h-3.5 text-emerald-600 shrink-0 group-hover:scale-110 transition-transform duration-150" />
        <span className="hidden lg:inline text-[11px] font-bold">Máy tính</span>
      </button>
      {isOpen && (
        <QuickCalculatorModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
      )}
    </>
  );
};
