import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  isKpi?: boolean;
  interactive?: boolean;
}

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  isKpi = false,
  interactive = false,
  ...props
}) => {
  return (
    <div
      className={`glass-panel rounded-2xl p-3.5 sm:p-5 md:p-6 transition-all duration-200 print:break-inside-avoid ${
        isKpi
          ? 'border-l-4 glass-panel-interactive'
          : interactive
            ? 'glass-panel-interactive'
            : 'glass-panel-hover'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', ...props }) => {
  return <div className={`mb-3 ${className}`} {...props}>{children}</div>;
};

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({ children, className = '', ...props }) => {
  return <h3 className={`text-base sm:text-lg font-serif font-bold tracking-tight text-family-text ${className}`} {...props}>{children}</h3>;
};

export const CardDescription: React.FC<React.HTMLAttributes<HTMLParagraphElement>> = ({ children, className = '', ...props }) => {
  return <p className={`text-xs text-family-textMuted leading-relaxed mt-0.5 ${className}`} {...props}>{children}</p>;
};

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ children, className = '', ...props }) => {
  return <div className={className} {...props}>{children}</div>;
};
