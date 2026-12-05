import React, { useState, useRef, useEffect } from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTooltipProps {
  text: string | React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right' | 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
  theme?: 'dark' | 'light';
  iconClassName?: string;
}

/**
 * Reusable premium help tooltip component.
 * Displays a styled floating explainer card on hover/click with smart viewport edge clamping.
 */
export const HelpTooltip: React.FC<HelpTooltipProps> = ({
  text,
  position = 'bottom',
  theme = 'light',
  iconClassName = '',
}) => {
  const [visible, setVisible] = useState(false);
  const [shiftX, setShiftX] = useState(0);
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visible || !triggerRef.current || typeof window === 'undefined') {
      setShiftX(0);
      return;
    }
    if (position === 'top' || position === 'bottom') {
      const rect = triggerRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const halfTooltip = 136; // ~272px / 2 + padding
      const vw = window.innerWidth;
      if (centerX - halfTooltip < 12) {
        setShiftX(12 - (centerX - halfTooltip));
      } else if (centerX + halfTooltip > vw - 12) {
        setShiftX((vw - 12) - (centerX + halfTooltip));
      } else {
        setShiftX(0);
      }
    }
  }, [visible, position]);

  const positionClasses = {
    top: 'bottom-full left-1/2 -translate-x-1/2 mb-2 origin-bottom',
    bottom: 'top-full left-1/2 -translate-x-1/2 mt-2 origin-top',
    left: 'right-full top-1/2 -translate-y-1/2 mr-2 origin-right',
    right: 'left-full top-1/2 -translate-y-1/2 ml-2 origin-left',
    'bottom-right': 'top-full right-0 mt-2 origin-top-right',
    'bottom-left': 'top-full left-0 mt-2 origin-top-left',
    'top-right': 'bottom-full right-0 mb-2 origin-bottom-right',
    'top-left': 'bottom-full left-0 mb-2 origin-bottom-left',
  };

  const themeClasses = theme === 'dark'
    ? 'bg-[#2c2119]/95 backdrop-blur-md border border-amber-400/25 shadow-2xl text-[#f3e8dc]'
    : 'bg-white/97 backdrop-blur-md border border-family-accent/20 shadow-family-md text-family-text';

  return (
    <div
      ref={triggerRef}
      className="relative inline-flex items-center ml-1.5 select-none group align-middle"
      onMouseEnter={() => { setVisible(true); }}
      onMouseLeave={() => { setVisible(false); }}
      onFocus={() => { setVisible(true); }}
      onBlur={() => { setVisible(false); }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setVisible(!visible);
      }}
      tabIndex={0}
      role="button"
      aria-expanded={visible}
    >
      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-family-accent/8 group-hover:bg-family-accent/18 group-hover:scale-110 transition">
        <HelpCircle className={`w-3.5 h-3.5 text-family-textLight group-hover:text-family-accent transition-colors cursor-help ${iconClassName}`} />
      </span>

      <div
        style={shiftX !== 0 ? { marginLeft: `${shiftX}px` } : undefined}
        className={`tooltip-spring absolute z-50 w-64 sm:w-72 p-3.5 rounded-2xl text-xs font-normal leading-relaxed text-left normal-case tracking-normal ${themeClasses} ${positionClasses[position]} ${
          visible ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto' : 'opacity-0 scale-90 translate-y-1 pointer-events-none'
        }`}
      >
        {text}
      </div>
    </div>
  );
};
