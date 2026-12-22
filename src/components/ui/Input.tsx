import React, { useState } from 'react';
import {
  normalizeDecimalDraftForCaller,
  sanitizeDecimalDraft,
  sanitizeIntegerDraft,
} from '../../utils/budgetAmount';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: React.ReactNode;
  suffix?: string;
  error?: string;
}

function createNormalizedChangeEvent(
  e: React.ChangeEvent<HTMLInputElement>,
  normalizedValue: string
): React.ChangeEvent<HTMLInputElement> {
  const numericValue = normalizedValue === '' ? NaN : Number(normalizedValue);
  const wrapTarget = (el: EventTarget & HTMLInputElement): EventTarget & HTMLInputElement =>
    new Proxy(el, {
      get(target, prop) {
        if (prop === 'value') return normalizedValue;
        if (prop === 'valueAsNumber') return numericValue;
        const val: unknown = Reflect.get(target, prop, target);
        return typeof val === 'function' ? val.bind(target) : val;
      },
    });

  const proxiedTarget = wrapTarget(e.target);
  const proxiedCurrentTarget = wrapTarget(e.currentTarget);

  return new Proxy(e, {
    get(ev, prop) {
      if (prop === 'target') return proxiedTarget;
      if (prop === 'currentTarget') return proxiedCurrentTarget;
      const val: unknown = Reflect.get(ev, prop, ev);
      return typeof val === 'function' ? val.bind(ev) : val;
    },
  });
}

export const Input: React.FC<InputProps> = ({
  label,
  suffix,
  error,
  className = '',
  id,
  type,
  value,
  onChange,
  onBlur,
  inputMode,
  step,
  min,
  max,
  ...props
}) => {
  const autoId = React.useId();
  const resolvedId = id ?? autoId;
  const [numericDraft, setNumericDraft] = useState<string | null>(null);

  const isNumericType = type === 'number';
  const minNum = min !== undefined ? Number(min) : NaN;
  const maxNum = max !== undefined ? Number(max) : NaN;
  const isDateRangeInt =
    step === undefined &&
    inputMode !== 'decimal' &&
    ((minNum === 1 && maxNum === 12) || (minNum >= 1900 && maxNum >= 2000));
  const isExplicitInteger =
    isNumericType &&
    (inputMode === 'numeric' || String(step) === '1' || isDateRangeInt);

  const allowNegative = min === undefined || Number(min) < 0;

  const hideSpinnersClass = isNumericType
    ? 'tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'
    : '';

  let paddingRightClass = '';
  if (suffix) {
    if (suffix.length >= 12) paddingRightClass = 'pr-32';
    else if (suffix.length > 8) paddingRightClass = 'pr-24';
    else if (suffix.length > 4) paddingRightClass = 'pr-20';
    else paddingRightClass = 'pr-12';
  }

  const resolvedType = isNumericType ? 'text' : type;
  const resolvedInputMode = isNumericType
    ? isExplicitInteger
      ? 'numeric'
      : 'decimal'
    : inputMode;
  const isControlledNumeric = isNumericType && value !== undefined;
  const displayValue = isControlledNumeric ? (numericDraft ?? value) : value;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isNumericType) {
      onChange?.(e);
      return;
    }

    const cleanDraft = isExplicitInteger
      ? sanitizeIntegerDraft(e.target.value, allowNegative)
      : sanitizeDecimalDraft(e.target.value, allowNegative);

    if (isControlledNumeric) {
      setNumericDraft(cleanDraft);
    }

    const normalized = normalizeDecimalDraftForCaller(cleanDraft);
    onChange?.(createNormalizedChangeEvent(e, normalized));
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (isNumericType) {
      setNumericDraft(null);
    }
    onBlur?.(e);
  };

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={resolvedId} className="block text-[11px] font-bold text-family-textMuted uppercase tracking-wider">
          {label}
        </label>
      )}
      <div className="relative rounded-xl">
        <input
          id={resolvedId}
          type={resolvedType}
          inputMode={resolvedInputMode}
          autoComplete={isNumericType ? 'off' : props.autoComplete}
          autoCorrect={isNumericType ? 'off' : props.autoCorrect}
          autoCapitalize={isNumericType ? 'off' : props.autoCapitalize}
          spellCheck={isNumericType ? false : props.spellCheck}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          min={min}
          max={max}
          step={step}
          className={`block w-full rounded-xl border border-family-accent/20 bg-white/85 py-2.5 px-3.5 text-sm text-family-text placeholder-family-textLight/55 shadow-2xs transition duration-150 hover:border-family-accent/35 focus:border-family-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-family-accent/20 disabled:bg-family-bgDark/30 disabled:text-family-textMuted ${paddingRightClass} ${hideSpinnersClass} ${error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''} ${className}`}
          {...props}
        />
        {suffix && (
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5">
            <span className="text-[11px] font-bold text-family-textLight uppercase tracking-wider">{suffix}</span>
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
    </div>
  );
};
