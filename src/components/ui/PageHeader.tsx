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
 * Space-efficient, responsive Page Header.
 * Compact single-line footprint on mobile (no vertical bloat), rich Private Family Office header on desktop.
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
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2.5">
          {icon && (
            <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white border border-family-accent/15 shadow-2xs items-center justify-center shrink-0">
              {icon}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-lg sm:text-2xl md:text-2xl font-serif font-bold tracking-tight text-family-text flex items-center flex-wrap gap-1 leading-tight">
              <span>{title}</span>
              {helpText && <HelpTooltip text={helpText} />}
              {badge}
            </h1>
            {subtitle && (
              <p className="hidden sm:block text-xs text-family-textMuted leading-snug mt-1 max-w-2xl">
                {subtitle}
              </p>
            )}
          </div>
        </div>
      </div>

      {actions && (
        <div className="w-full md:w-auto flex items-center shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};
