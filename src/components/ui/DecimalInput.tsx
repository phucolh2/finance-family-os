import React, { useState } from 'react';
import { parseDecimalInput, sanitizeDecimalDraft } from '../../utils/budgetAmount';

export interface DecimalNumberInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'defaultValue'
  > {
  value: number | '';
  onValueChange?: (value: number, rawText: string) => void;
  allowNegative?: boolean;
  emptyWhenZero?: boolean;
}

/**
 * Ô nhập số thập phân đa ngôn ngữ cho iOS/Android/Desktop (hỗ trợ cả dấu '.' Tiếng Anh lẫn dấu ',' Tiếng Việt).
 * Dùng type="text" + inputMode="decimal" để tránh WebKit chặn dấu thập phân khi <html lang="vi">.
 */
export const DecimalNumberInput: React.FC<DecimalNumberInputProps> = ({
  value,
  onValueChange,
  allowNegative = false,
  emptyWhenZero = false,
  onBlur,
  ...props
}) => {
  const [draft, setDraft] = useState<string | null>(null);

  const numericDisplay =
    value === '' ? '' : emptyWhenZero && value === 0 ? '' : String(value);
  const displayValue = draft !== null ? draft : numericDisplay;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitizeDecimalDraft(e.target.value, allowNegative);
    setDraft(clean);
    if (!onValueChange) return;
    if (clean.trim() === '') {
      onValueChange(0, '');
      return;
    }
    const parsed = parseDecimalInput(clean, allowNegative);
    onValueChange(parsed, clean);
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      value={displayValue}
      onChange={handleChange}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
      {...props}
    />
  );
};
