import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: React.ReactNode;
  suffix?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({
  label,
  suffix,
  error,
  className = '',
  id,
  type,
  ...props
}) => {
  const autoId = React.useId();
  const resolvedId = id ?? autoId;
  const hideSpinnersClass = type === 'number'
    ? 'tabular-nums [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none'
    : '';

  let paddingRightClass = '';
  if (suffix) {
    if (suffix.length >= 12) paddingRightClass = 'pr-32';
    else if (suffix.length > 8) paddingRightClass = 'pr-24';
    else if (suffix.length > 4) paddingRightClass = 'pr-20';
    else paddingRightClass = 'pr-12';
  }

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
          type={type}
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
