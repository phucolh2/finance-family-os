import React, { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import {
  type MoneyInputUnit,
  roundMillion,
  thousandToMillion,
  millionToThousand,
  parseNonNegativeDecimal,
} from '../../utils/budgetAmount';
import { formatTableMoneyVNDMillion } from '../../utils/format';

interface AmountInputProps {
  label?: React.ReactNode;
  valueMillion: number | '';
  onChangeMillion: (valueMillion: number, rawMillionText: string) => void;
  unit?: MoneyInputUnit;
  onUnitChange?: (unit: MoneyInputUnit) => void;
  defaultUnit?: MoneyInputUnit;
  placeholderMillion?: string;
  placeholderThousand?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  id?: string;
  className?: string;
  error?: string;
  showEquivalentHint?: boolean;
  unitSuffixMillion?: string;
}

/**
 * Ô nhập tiền tệ đa đơn vị: cho phép nhập theo "triệu" (tối đa 3 chữ số thập phân, VD: 0.055)
 * hoặc chuyển nhanh sang "ngàn đồng" (VD: 55). Giá trị lưu xuống luôn là triệu VND.
 */
export const AmountInput: React.FC<AmountInputProps> = ({
  label,
  valueMillion,
  onChangeMillion,
  unit: controlledUnit,
  onUnitChange,
  defaultUnit = 'million',
  placeholderMillion = 'VD: 1.5 hoặc 0.055',
  placeholderThousand = 'VD: 550 hoặc 1500',
  required,
  disabled,
  readOnly,
  id,
  className = '',
  error,
  showEquivalentHint = true,
  unitSuffixMillion = 'triệu',
}) => {
  const [internalUnit, setInternalUnit] = useState<MoneyInputUnit>(defaultUnit);
  const unit = controlledUnit ?? internalUnit;
  const [draftState, setDraftState] = useState<{ unit: MoneyInputUnit; value: string } | null>(null);
  const draft = draftState?.unit === unit ? draftState.value : null;

  const numericMillion =
    typeof valueMillion === 'number' && Number.isFinite(valueMillion)
      ? Math.max(0, valueMillion)
      : 0;

  const displayValue: string | number =
    draft !== null
      ? draft
      : valueMillion === ''
        ? ''
        : unit === 'thousand'
          ? millionToThousand(numericMillion)
          : roundMillion(numericMillion);

  const handleToggleUnit = () => {
    if (disabled) return;
    const nextUnit: MoneyInputUnit = unit === 'million' ? 'thousand' : 'million';
    setDraftState(null);
    if (onUnitChange) {
      onUnitChange(nextUnit);
    } else {
      setInternalUnit(nextUnit);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraftState({ unit, value: raw });
    if (raw.trim() === '') {
      onChangeMillion(0, '');
      return;
    }
    const parsed = parseNonNegativeDecimal(raw);
    const nextMillion = unit === 'thousand' ? thousandToMillion(parsed) : parsed;
    onChangeMillion(nextMillion, String(nextMillion));
  };

  const showHint = showEquivalentHint && numericMillion > 0;
  const equivalentText =
    unit === 'thousand'
      ? `= ${formatTableMoneyVNDMillion(numericMillion)}`
      : `= ${millionToThousand(numericMillion).toLocaleString('en-US')} ngàn đồng`;

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={id} className="block text-[11px] font-bold text-family-textMuted uppercase tracking-wider">
          {label}
        </label>
      )}
      <div className="relative rounded-xl">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          value={displayValue}
          onChange={handleChange}
          onBlur={() => {
            setDraftState(null);
          }}
          placeholder={unit === 'thousand' ? placeholderThousand : placeholderMillion}
          className={`block w-full rounded-xl border border-family-accent/20 bg-white/85 py-2.5 pl-3.5 pr-24 text-sm text-family-text placeholder-family-textLight/55 shadow-2xs transition duration-150 hover:border-family-accent/35 focus:border-family-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-family-accent/20 disabled:bg-family-bgDark/30 disabled:text-family-textMuted tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
            readOnly ? 'bg-gray-100 cursor-not-allowed text-gray-500' : ''
          } ${error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''} ${className}`}
        />
        <div className="absolute inset-y-0 right-1.5 flex items-center">
          <button
            type="button"
            onClick={handleToggleUnit}
            disabled={disabled}
            title={
              unit === 'million'
                ? 'Đang nhập Triệu (tối đa 3 số lẻ). Nhấn để đổi sang Ngàn đồng'
                : 'Đang nhập Ngàn đồng (1 triệu = 1,000 ngàn). Nhấn để đổi sang Triệu'
            }
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-family-bgDark/75 hover:bg-family-accent/15 border border-family-accent/20 text-[11px] font-bold text-family-accentDark transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>{unit === 'thousand' ? 'ngàn' : unitSuffixMillion}</span>
            <ArrowLeftRight className="w-2.5 h-2.5 opacity-75" />
          </button>
        </div>
      </div>
      {showHint && (
        <p className="text-[11px] text-family-textLight tabular-nums font-medium">{equivalentText}</p>
      )}
      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
    </div>
  );
};
