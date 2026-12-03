import React from 'react';
import { HelpTooltip } from './HelpTooltip';

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  helpText?: string | React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Standardized Private Family Office Hero Header across screens.
 * Prevents top clipping, guarantees consistent typography, accent bar, HelpTooltip, and right-aligned controls.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  helpText,
  icon,
  badge,
  actions,
  className = '',
}) => {
  return (
    <div className={`pt-1 pb-2 flex flex-col lg:flex-row lg:items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3 flex-wrap">
          {icon && (
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-family-bgDark to-white border border-family-accent/20 shadow-2xs flex items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-serif font-bold tracking-tight text-family-text flex items-center flex-wrap gap-1.5 leading-snug">
              <span>{title}</span>
              {helpText && <HelpTooltip text={helpText} />}
              {badge}
            </h1>
            <div className="h-1 w-16 bg-gradient-to-r from-family-accent via-amber-400/70 to-transparent rounded-full mt-2" />
          </div>
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-family-textMuted leading-relaxed mt-2.5 max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex items-center flex-wrap gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};
