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
import {
  roundMillion,
  roundRatio,
  parseNonNegativeDecimal,
  sanitizeDecimalDraft,
  sanitizeIntegerDraft,
} from '../../utils/budgetAmount';

interface CalcHistoryEntry {
  id: string;
  expr: string;
  unit: CalcInputUnit;
  millionValue: number;
  copyText: string;
}

type CalcTab = 'calc' | 'percent' | 'asset';

interface QuickCalcDraftState {
  activeTab: CalcTab;
  expr: string;
  inputUnit: CalcInputUnit;
  customBaseMillion: string;
  percentInput: string;
  portionMillionInput: string;
  qtyInput: string;
  unitPriceMillion: string;
  ratePrincipal: string;
  rateAnnual: string;
  rateMonths: string;
}

const HISTORY_STORAGE_KEY = 'family_quick_calc_history';
const DRAFT_STORAGE_KEY = 'family_quick_calc_draft_v1';
const MAX_HISTORY = 8;
let calcOpCounter = 0;

function nextCalcToken(): number {
  calcOpCounter += 1;
  return calcOpCounter;
}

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

function loadCalcDraft(defaultRateAnnual: number): QuickCalcDraftState {
  const defaults: QuickCalcDraftState = {
    activeTab: 'calc',
    expr: '',
    inputUnit: 'million',
    customBaseMillion: '',
    percentInput: '10',
    portionMillionInput: '5',
    qtyInput: '10',
    unitPriceMillion: '8.5',
    ratePrincipal: '100',
    rateAnnual: String(defaultRateAnnual),
    rateMonths: '6',
  };
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<QuickCalcDraftState>;
    const validTab: CalcTab =
      parsed.activeTab === 'percent' || parsed.activeTab === 'asset' ? parsed.activeTab : 'calc';
    const validUnit: CalcInputUnit =
      parsed.inputUnit === 'thousand' || parsed.inputUnit === 'vnd' ? parsed.inputUnit : 'million';
    return {
      activeTab: validTab,
      expr: typeof parsed.expr === 'string' ? parsed.expr : defaults.expr,
      inputUnit: validUnit,
      customBaseMillion:
        typeof parsed.customBaseMillion === 'string'
          ? parsed.customBaseMillion
          : defaults.customBaseMillion,
      percentInput:
        typeof parsed.percentInput === 'string' ? parsed.percentInput : defaults.percentInput,
      portionMillionInput:
        typeof parsed.portionMillionInput === 'string'
          ? parsed.portionMillionInput
          : defaults.portionMillionInput,
      qtyInput: typeof parsed.qtyInput === 'string' ? parsed.qtyInput : defaults.qtyInput,
      unitPriceMillion:
        typeof parsed.unitPriceMillion === 'string'
          ? parsed.unitPriceMillion
          : defaults.unitPriceMillion,
      ratePrincipal:
        typeof parsed.ratePrincipal === 'string' ? parsed.ratePrincipal : defaults.ratePrincipal,
      rateAnnual: typeof parsed.rateAnnual === 'string' ? parsed.rateAnnual : defaults.rateAnnual,
      rateMonths: typeof parsed.rateMonths === 'string' ? parsed.rateMonths : defaults.rateMonths,
    };
  } catch {
    return defaults;
  }
}

function saveCalcDraft(draft: QuickCalcDraftState): void {
  try {
    localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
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
  const defaultRate = state.assumptions?.savingsInterestRateAnnual ?? 5.5;

  const initialDraft = useMemo(() => loadCalcDraft(defaultRate), [defaultRate]);

  const [activeTab, setActiveTab] = useState<CalcTab>(initialDraft.activeTab);
  const [expr, setExpr] = useState<string>(initialDraft.expr);
  const [inputUnit, setInputUnit] = useState<CalcInputUnit>(initialDraft.inputUnit);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => loadCalcHistory());
  const [copyStatus, setCopyStatus] = useState<{ label: string; token: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Tab 2 states (% of observation period income / budget)
  const [customBaseMillion, setCustomBaseMillion] = useState<string>(initialDraft.customBaseMillion);
  const [percentInput, setPercentInput] = useState<string>(initialDraft.percentInput);
  const [portionMillionInput, setPortionMillionInput] = useState<string>(
    initialDraft.portionMillionInput
  );

  // Tab 3 states (Asset / Interest quick converter)
  const [qtyInput, setQtyInput] = useState<string>(initialDraft.qtyInput);
  const [unitPriceMillion, setUnitPriceMillion] = useState<string>(initialDraft.unitPriceMillion);
  const [ratePrincipal, setRatePrincipal] = useState<string>(initialDraft.ratePrincipal);
  const [rateAnnual, setRateAnnual] = useState<string>(initialDraft.rateAnnual);
  const [rateMonths, setRateMonths] = useState<string>(initialDraft.rateMonths);

  // Persist every change immediately so closing/reopening/reloading keeps exact previous state
  useEffect(() => {
    saveCalcDraft({
      activeTab,
      expr,
      inputUnit,
      customBaseMillion,
      percentInput,
      portionMillionInput,
      qtyInput,
      unitPriceMillion,
      ratePrincipal,
      rateAnnual,
      rateMonths,
    });
  }, [
    activeTab,
    expr,
    inputUnit,
    customBaseMillion,
    percentInput,
    portionMillionInput,
    qtyInput,
    unitPriceMillion,
    ratePrincipal,
    rateAnnual,
    rateMonths,
  ]);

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
    if (!isOpen || activeTab !== 'calc') return undefined;
    // Chỉ tự focus ô nhập liệu trên thiết bị có chuột/bàn phím cứng để tránh bật bàn phím che mất bàn phím số trên điện thoại
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarsePointer) return undefined;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => {
      window.clearTimeout(t);
    };
  }, [isOpen, activeTab]);

  const handleCopyValue = async (text: string, label: string) => {
    const ok = await copyTextToClipboard(text);
    const token = nextCalcToken();
    if (ok) {
      setCopyStatus({ label: `Đã copy ${label}: ${text}`, token });
    } else {
      setCopyStatus({ label: `Hãy bôi đen & Ctrl+C: ${text}`, token });
    }
    window.setTimeout(() => {
      setCopyStatus((prev) => (prev?.token === token ? null : prev));
    }, 2600);
  };

  const pushToHistory = () => {
    if (!evalResult.ok || !expr.trim()) return;
    const entry: CalcHistoryEntry = {
      id: `calc_${nextCalcToken()}`,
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
          aria-label="Máy tính Nhanh Thông minh"
          className={`relative z-10 w-full sm:max-w-xl h-[92dvh] sm:h-[min(660px,88dvh)] bg-[#faf7f2] rounded-t-3xl sm:rounded-3xl border border-family-accent/20 shadow-family-md flex flex-col overflow-hidden tabular-nums ${panelAnimClass}`}
          onClick={(e) => { e.stopPropagation(); }}
        >
          {/* Mobile sheet grab handle */}
          <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-white shrink-0" aria-hidden="true">
            <span className="w-10 h-1 rounded-full bg-stone-300/80" />
          </div>

          {/* Unified Header */}
          <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-family-accent/12 bg-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-family-accent to-amber-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <Calculator className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-serif font-bold text-family-text flex items-center gap-1.5 truncate">
                  <span>Máy tính Nhanh</span>
                  <HelpTooltip text="Gõ biểu thức có đơn vị (VD: 450k + 320k, (1.2tr + 350k)/2, 100 + 10%) rồi bấm Copy số để dán trực tiếp (Ctrl+V) vào mọi ô nhập liệu. Dữ liệu nháp tự động giữ nguyên khi đóng mở lại. Phím tắt: Alt+C." />
                </h3>
                <p className="text-[10px] sm:text-[11px] text-family-textMuted truncate">
                  Quy đổi Triệu VND (3 số lẻ) · Tự lưu trạng thái khi thoát
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng máy tính nhanh"
              className="p-2.5 sm:p-1.5 rounded-xl text-stone-400 hover:text-family-text hover:bg-family-bgDark/60 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Unified Feature Mode Tabs */}
          <div className="px-4 pt-2 sm:pt-2.5 pb-2 bg-white/85 border-b border-family-accent/10 shrink-0">
            <div className="grid grid-cols-3 gap-1.5 bg-family-bgDark/70 p-1 rounded-xl border border-family-accent/12 text-xs sm:text-[11px] font-bold">
              <button
                type="button"
                aria-pressed={activeTab === 'calc'}
                onClick={() => { setActiveTab('calc'); }}
                className={`min-h-[40px] sm:min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'calc'
                    ? 'bg-white text-family-accent shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Calculator className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tính & Copy</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'percent'}
                onClick={() => { setActiveTab('percent'); }}
                className={`min-h-[40px] sm:min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'percent'
                    ? 'bg-white text-family-accent shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Percent className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">% Thu nhập</span>
              </button>
              <button
                type="button"
                aria-pressed={activeTab === 'asset'}
                onClick={() => { setActiveTab('asset'); }}
                className={`min-h-[40px] sm:min-h-[34px] px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                  activeTab === 'asset'
                    ? 'bg-white text-family-accent shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Vàng · Lãi</span>
              </button>
            </div>
          </div>

          {/* Live Copy Status Toast (always accessible via aria-live, no dead gap when idle) */}
          <div
            role="status"
            aria-live="polite"
            className={copyStatus ? 'px-4 pt-2 shrink-0' : 'sr-only'}
          >
            {copyStatus && (
              <div className="px-3 py-1.5 rounded-xl bg-family-accent text-white text-xs sm:text-[11px] font-bold flex items-center gap-1.5 shadow-2xs animate-fade-in">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{copyStatus.label}</span>
              </div>
            )}
          </div>

          {/* Scrollable Body (Consistent container across all 3 tabs + iOS safe-area bottom) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
            {activeTab === 'calc' && (
              <>
                {/* Input Unit Scale for bare numbers */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs sm:text-[11px] font-bold text-family-textMuted">
                    Số nhập không kèm chữ là:
                  </span>
                  <div className="inline-flex bg-white p-0.5 rounded-xl border border-family-accent/18 text-xs sm:text-[11px] font-bold">
                    {[
                      { id: 'million' as CalcInputUnit, label: 'Triệu' },
                      { id: 'thousand' as CalcInputUnit, label: 'Ngàn (k)' },
                      { id: 'vnd' as CalcInputUnit, label: 'VNĐ' },
                    ].map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => { setInputUnit(u.id); }}
                        className={`min-h-[34px] sm:min-h-0 px-2.5 py-1 rounded-lg transition cursor-pointer ${
                          inputUnit === u.id
                            ? 'bg-family-accent text-white shadow-2xs'
                            : 'text-family-textMuted hover:text-family-text'
                        }`}
                      >
                        {u.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Expression Display & Live Result Box */}
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="text"
                    aria-label="Biểu thức tính toán"
                    value={expr}
                    onChange={(e) => { setExpr(e.target.value); }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        pushToHistory();
                      }
                    }}
                    placeholder={
                      inputUnit === 'million'
                        ? 'VD: 450k + 320k'
                        : inputUnit === 'thousand'
                          ? 'VD: 450 + 320'
                          : 'VD: 450000 + 320000'
                    }
                    className="w-full text-right text-base font-sans font-bold text-family-text bg-family-bgDark/30 rounded-xl px-3 py-2.5 sm:py-2 border border-family-accent/15 placeholder:text-family-textLight/60 focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                  />

                  <div className="flex items-end justify-between gap-2 pt-0.5">
                    <div className="text-left min-w-0">
                      {evalResult.ok ? (
                        <>
                          <div className="text-[11px] text-family-textMuted font-medium">
                            = {evalResult.vndValue.toLocaleString('en-US')} đ
                          </div>
                          {incomeSharePercent !== null && (
                            <div className="text-[11px] font-bold text-family-accentDark mt-0.5">
                              ≈ {incomeSharePercent}% thu nhập ({resolvedPeriodKey})
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="text-[11px] text-family-textMuted font-medium">
                          {expr.trim() ? evalResult.error : 'Gõ phép tính hoặc bấm phím bên dưới'}
                        </div>
                      )}
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-family-textLight block">
                        Kết quả (Triệu VND)
                      </span>
                      <span
                        data-testid="calc-million-result"
                        className="text-xl sm:text-2xl font-extrabold text-family-accent"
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
                      className="col-span-2 min-h-[44px] sm:min-h-[38px] py-2 px-3 rounded-xl bg-family-accent hover:bg-family-accentDark text-white text-xs sm:text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.98]"
                    >
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Copy số ({evalResult.numericCopyText})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyValue(
                          formatTableMoneyVNDMillion(evalResult.millionValue),
                          'chữ chuẩn'
                        );
                      }}
                      className="min-h-[44px] sm:min-h-[38px] py-2 px-2 rounded-xl bg-family-accent/10 hover:bg-family-accent/18 border border-family-accent/25 text-family-accentDark text-xs sm:text-[11px] font-bold flex items-center justify-center gap-1 transition cursor-pointer"
                      title="Copy kèm đơn vị triệu / tỷ để dán tin nhắn"
                    >
                      <Copy className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                      <span>Copy chữ</span>
                    </button>
                  </div>
                </div>

                {/* Smart Quick Operations for Family Finance */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {[
                    { label: '÷ 2 Vợ/Chồng', fn: (v: number) => `${roundMillion(v / 2)}` },
                    { label: '÷ 12 Tháng', fn: (v: number) => `${roundMillion(v / 12)}` },
                    { label: '× 12 Năm', fn: (v: number) => `${roundMillion(v * 12)}` },
                    { label: '+10% VAT', fn: (v: number) => `${roundMillion(v * 1.1)}` },
                  ].map((pill) => (
                    <button
                      key={pill.label}
                      type="button"
                      onClick={() => { handleApplyTransform(pill.fn); }}
                      className="min-h-[38px] sm:min-h-[32px] px-2.5 py-1 rounded-xl sm:rounded-lg bg-white hover:bg-family-bgDark/60 border border-family-accent/20 text-family-accentDark text-xs sm:text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>

                {/* Compact Tactile Keypad (44px touch targets on mobile) */}
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'AC', val: 'AC', cls: 'bg-rose-50/90 text-rose-700 border-rose-200 hover:bg-rose-100' },
                    { label: '(', val: '(', cls: 'bg-family-bgDark/65 text-family-text border-stone-200 hover:bg-family-bgDark' },
                    { label: ')', val: ')', cls: 'bg-family-bgDark/65 text-family-text border-stone-200 hover:bg-family-bgDark' },
                    { label: '⌫', val: 'DEL', cls: 'bg-family-bgDark/65 text-family-text border-stone-200 hover:bg-family-bgDark' },
                    { label: '7', val: '7' },
                    { label: '8', val: '8' },
                    { label: '9', val: '9' },
                    { label: '÷', val: ' / ', cls: 'bg-amber-50/80 text-family-accentDark border-amber-200/80 hover:bg-amber-100 font-extrabold' },
                    { label: '4', val: '4' },
                    { label: '5', val: '5' },
                    { label: '6', val: '6' },
                    { label: '×', val: ' * ', cls: 'bg-amber-50/80 text-family-accentDark border-amber-200/80 hover:bg-amber-100 font-extrabold' },
                    { label: '1', val: '1' },
                    { label: '2', val: '2' },
                    { label: '3', val: '3' },
                    { label: '−', val: ' - ', cls: 'bg-amber-50/80 text-family-accentDark border-amber-200/80 hover:bg-amber-100 font-extrabold' },
                    { label: '0', val: '0' },
                    { label: '.', val: '.' },
                    { label: '%', val: '%' },
                    { label: '+', val: ' + ', cls: 'bg-amber-50/80 text-family-accentDark border-amber-200/80 hover:bg-amber-100 font-extrabold' },
                    { label: 'k (×10⁻³)', val: 'k', cls: 'bg-family-accent/10 text-family-accentDark border-family-accent/20 hover:bg-family-accent/18 text-xs sm:text-[11px]' },
                    { label: 'tr (triệu)', val: 'tr', cls: 'bg-family-accent/10 text-family-accentDark border-family-accent/20 hover:bg-family-accent/18 text-xs sm:text-[11px]' },
                    { label: '= Lưu', val: '=', cls: 'col-span-2 bg-family-accent hover:bg-family-accentDark text-white border-family-accent' },
                  ].map((btn) => (
                    <button
                      key={btn.label}
                      type="button"
                      onClick={() => { handleKeyPressCalc(btn.val); }}
                      className={`h-11 sm:h-10 rounded-xl border text-base sm:text-sm font-bold flex items-center justify-center transition cursor-pointer active:scale-95 ${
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
                    <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                      {history.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white border border-family-accent/15 text-[11px]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setExpr(item.expr);
                              setInputUnit(item.unit);
                            }}
                            className="text-left text-family-textMuted hover:text-family-text truncate flex-1 font-medium cursor-pointer"
                          >
                            {item.expr} = <strong className="text-family-text">{formatTableMoneyVNDMillion(item.millionValue)}</strong>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void handleCopyValue(item.copyText, 'từ lịch sử');
                            }}
                            className="px-2 py-0.5 rounded-md bg-family-accent/10 hover:bg-family-accent/20 text-family-accentDark font-bold shrink-0 cursor-pointer"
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
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-family-text flex items-center gap-1.5">
                      Gốc tính toán (Mặc định: Thu nhập {resolvedPeriodKey || 'tháng'})
                      <HelpTooltip text="Lấy tự động Thu nhập tháng quan sát từ hệ thống (chỉ đọc) hoặc nhập số tùy ý để tính nhanh tỷ lệ % phân bổ ngân sách rồi Copy sang Cây Ngân Sách." />
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={customBaseMillion}
                      onChange={(e) => { setCustomBaseMillion(sanitizeDecimalDraft(e.target.value, false)); }}
                      placeholder={`Mặc định: ${roundMillion(periodIncome)} triệu`}
                      className="flex-1 min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-3 py-2 text-base sm:text-xs font-bold text-family-text focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                    />
                    {customBaseMillion && (
                      <button
                        type="button"
                        onClick={() => { setCustomBaseMillion(''); }}
                        className="min-h-[42px] sm:min-h-[36px] px-3 py-2 rounded-xl bg-family-bgDark/70 hover:bg-family-bgDark text-xs font-semibold text-family-textMuted cursor-pointer shrink-0"
                      >
                        Dùng thu nhập
                      </button>
                    )}
                  </div>
                </div>

                {/* Calculator 2A: % -> Triệu */}
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
                  <span className="text-xs font-bold text-family-text block">
                    1. Từ % Ngân sách → Số tiền (triệu)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={percentInput}
                      onChange={(e) => { setPercentInput(sanitizeDecimalDraft(e.target.value, false)); }}
                      className="w-24 min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-3 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                    />
                    <span className="text-xs font-bold text-family-textMuted">% của {formatTableMoneyVNDMillion(effectiveBaseMillion)} =</span>
                    <strong className="text-sm sm:text-base font-extrabold text-family-accent ml-auto">
                      {formatTableMoneyVNDMillion(pctToMillion)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(pctToMillion), 'số tiền');
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] py-2 rounded-xl bg-family-accent hover:bg-family-accentDark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy số ({pctToMillion})
                  </button>
                </div>

                {/* Calculator 2B: Triệu -> % */}
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
                  <span className="text-xs font-bold text-family-text block">
                    2. Từ Số tiền (triệu) → Chiếm bao nhiêu %
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={portionMillionInput}
                      onChange={(e) => { setPortionMillionInput(sanitizeDecimalDraft(e.target.value, false)); }}
                      className="w-24 min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-3 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                    />
                    <span className="text-xs font-bold text-family-textMuted">triệu / {formatTableMoneyVNDMillion(effectiveBaseMillion)} =</span>
                    <strong className="text-sm sm:text-base font-extrabold text-family-accent ml-auto">
                      {portionPercent}%
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(portionPercent), 'tỷ lệ %');
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] py-2 rounded-xl bg-family-accent hover:bg-family-accentDark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy tỷ lệ % ({portionPercent})
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'asset' && (
              <div className="space-y-3">
                {/* Asset Quantity * Unit Price */}
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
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
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        value={qtyInput}
                        onChange={(e) => { setQtyInput(sanitizeDecimalDraft(e.target.value, false)); }}
                        className="w-full min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-2.5 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Đơn giá (triệu/đơn vị)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        value={unitPriceMillion}
                        onChange={(e) => { setUnitPriceMillion(sanitizeDecimalDraft(e.target.value, false)); }}
                        className="w-full min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-2.5 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-family-textMuted">Thành tiền:</span>
                    <strong className="text-base font-extrabold text-family-accent">
                      {formatTableMoneyVNDMillion(assetTotalMillion)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(assetTotalMillion), 'tổng vốn');
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] py-2 rounded-xl bg-family-accent hover:bg-family-accentDark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy tổng vốn ({assetTotalMillion})
                  </button>
                </div>

                {/* Quick Deposit Interest Preview */}
                <div className="p-3.5 rounded-2xl bg-white border border-family-accent/15 shadow-2xs space-y-2.5">
                  <span className="text-xs font-bold text-family-text flex items-center gap-1.5">
                    2. Ước tính nhanh Lãi Sổ Tiết Kiệm
                    <HelpTooltip text="Tính nhanh tiền lãi nhận được khi gửi sổ tiết kiệm hoặc Quỹ tích lũy mục tiêu theo kỳ hạn." />
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Gốc (triệu)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        value={ratePrincipal}
                        onChange={(e) => { setRatePrincipal(sanitizeDecimalDraft(e.target.value, false)); }}
                        className="w-full min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-2.5 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Lãi %/năm
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        value={rateAnnual}
                        onChange={(e) => { setRateAnnual(sanitizeDecimalDraft(e.target.value, false)); }}
                        className="w-full min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-2.5 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                        Số tháng
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        value={rateMonths}
                        onChange={(e) => { setRateMonths(sanitizeIntegerDraft(e.target.value, false)); }}
                        className="w-full min-h-[42px] sm:min-h-[36px] bg-family-bgDark/30 border border-family-accent/15 rounded-xl px-2.5 py-2 text-base sm:text-xs font-bold text-right focus:outline-none focus:border-family-accent focus:bg-white transition-colors"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-family-textMuted">
                      Tổng gốc + lãi: <strong>{formatTableMoneyVNDMillion(roundMillion(pVal + interestMillion))}</strong>
                    </span>
                    <strong className="text-family-accent">+{formatTableMoneyVNDMillion(interestMillion)}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopyValue(String(interestMillion), 'tiền lãi');
                    }}
                    className="w-full min-h-[44px] sm:min-h-[38px] py-2 rounded-xl bg-family-accent hover:bg-family-accentDark text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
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
        onClick={() => { setIsOpen(true); }}
        className="group inline-flex items-center justify-center gap-1 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 py-1.5 rounded-full bg-family-accent/10 hover:bg-family-accent/18 border border-family-accent/25 text-family-accentDark btn-spring cursor-pointer active:scale-95 shadow-2xs"
        title="Máy tính nhanh thông minh & Copy kết quả (Alt+C)"
        aria-label="Mở máy tính nhanh"
      >
        <Calculator className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-family-accent shrink-0 group-hover:scale-110 transition-transform duration-150" />
        <span className="hidden lg:inline text-[11px] font-bold">Máy tính</span>
      </button>
      {isOpen && (
        <QuickCalculatorModal isOpen={isOpen} onClose={() => { setIsOpen(false); }} />
      )}
    </>
  );
};
