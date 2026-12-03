import React from 'react';

interface SelectOption {
  value: string | number;
  label: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  error?: string;
}

export const Select: React.FC<SelectProps> = ({
  label,
  options,
  error,
  className = '',
  id,
  ...props
}) => {
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label htmlFor={id} className="block text-[11px] font-bold text-family-textMuted uppercase tracking-wider">
          {label}
        </label>
      )}
      <select
        id={id}
        className={`block w-full rounded-xl border border-family-accent/20 bg-white/85 py-2.5 px-3.5 text-sm text-family-text shadow-2xs transition-all duration-150 cursor-pointer hover:border-family-accent/35 focus:border-family-accent focus:bg-white focus:outline-none focus:ring-2 focus:ring-family-accent/20 disabled:bg-family-bgDark/30 disabled:text-family-textMuted ${
          error ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20' : ''
        } ${className}`}
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs text-red-600 font-semibold">{error}</p>}
    </div>
  );
};
