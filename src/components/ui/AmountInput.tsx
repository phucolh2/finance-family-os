import React, { useState } from 'react';
import {
  roundMillion,
  parseNonNegativeDecimal,
  sanitizeDecimalDraft,
} from '../../utils/budgetAmount';

interface AmountInputProps {
  label?: React.ReactNode;
  valueMillion: number | '';
  onChangeMillion: (valueMillion: number, rawMillionText: string) => void;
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
 * Ô nhập tiền tệ chuẩn (Triệu VND): hỗ trợ tối đa 3 chữ số thập phân (VD: 0.055 = 55 ngàn).
 */
export const AmountInput: React.FC<AmountInputProps> = ({
  label,
  valueMillion,
  onChangeMillion,
  placeholderMillion = 'VD: 1.5 hoặc 0.055',
  required,
  disabled,
  readOnly,
  id,
  className = '',
  error,
  unitSuffixMillion = 'triệu',
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  const numericMillion =
    typeof valueMillion === 'number' && Number.isFinite(valueMillion)
      ? Math.max(0, valueMillion)
      : 0;

  const displayValue: string | number =
    draft !== null
      ? draft
      : valueMillion === ''
        ? ''
        : roundMillion(numericMillion);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = sanitizeDecimalDraft(e.target.value, false);
    setDraft(raw);
    if (raw.trim() === '') {
      onChangeMillion(0, '');
      return;
    }
    const parsed = parseNonNegativeDecimal(raw);
    onChangeMillion(parsed, String(parsed));
  };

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
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          value={displayValue}
          onChange={handleChange}
          onBlur={() => {
            setDraft(null);
          }}
          placeholder={placeholderMillion}
          className={`block w-full rounded-xl border border-family-accent/20 bg-white/85 py-2.5 pl-3.5 pr-16 text-sm text-family-text placeholder-family-textLight/55 shadow-2xs transition duration-150 hover:border-family-accent/35 focus:border-family-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-family-accent/20 disabled:bg-family-bgDark/30 disabled:text-family-textMuted tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
            readOnly ? 'bg-gray-100 cursor-not-allowed text-gray-500' : ''
          } ${error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''} ${className}`}
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-bold text-family-textMuted">
          {unitSuffixMillion}
        </span>
      </div>
      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
    </div>
  );
};
