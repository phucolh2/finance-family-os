import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className = '',
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}) => {
  const baseStyle =
    'inline-flex items-center justify-center font-sans font-semibold rounded-xl btn-spring cursor-pointer select-none hover:-translate-y-0.5 active:scale-[0.96] active:translate-y-0 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none';

  const variants = {
    primary:
      'bg-family-accent hover:bg-family-accentDark text-white shadow-sm shadow-family-accent/25 hover:shadow-md hover:shadow-family-accent/30 focus:ring-family-accent',
    secondary:
      'bg-family-bgDark hover:bg-family-bgDeep text-family-text border border-family-accent/15 focus:ring-family-textLight',
    outline:
      'bg-white/75 border border-family-accent/25 hover:border-family-accent hover:bg-family-bgDark/70 text-family-accentDark shadow-2xs focus:ring-family-accent',
    danger:
      'bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-600/20 focus:ring-red-500',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs gap-1.5',
    md: 'px-4 py-2 text-sm gap-2',
    lg: 'px-6 py-3 text-base gap-2',
  };

  return (
    <button
      type={type}
      className={`${baseStyle} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
