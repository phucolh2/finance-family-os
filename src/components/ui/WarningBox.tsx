import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Info } from 'lucide-react';

interface WarningBoxProps {
  type?: 'info' | 'warning' | 'danger' | 'success';
  message: string;
  className?: string;
}

export const WarningBox: React.FC<WarningBoxProps> = ({
  type = 'warning',
  message,
  className = '',
}) => {
  const styles = {
    info: 'bg-sky-50/90 border-sky-200/80 text-sky-900',
    warning: 'bg-amber-50/90 border-amber-200/80 text-amber-900',
    danger: 'bg-red-50/90 border-red-200/80 text-red-800',
    success: 'bg-emerald-50/90 border-emerald-200/80 text-emerald-900',
  };

  const icons = {
    info: <Info className="w-4 h-4 mt-0.5 shrink-0 text-sky-600" />,
    warning: <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-family-accent" />,
    danger: <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />,
    success: <CheckCircle className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />,
  };

  return (
    <div className={`flex items-start gap-2.5 px-4 py-3 rounded-2xl border text-xs sm:text-sm font-medium shadow-2xs ${styles[type]} ${className}`}>
      {icons[type]}
      <div className="leading-relaxed">{message}</div>
    </div>
  );
};
