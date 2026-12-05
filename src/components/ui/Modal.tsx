import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';

interface PortalOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  children: (ctx: { isClosing: boolean; panelAnimClass: string }) => React.ReactNode;
  backdropClassName?: string;
  zIndexClass?: string;
  containerClassName?: string;
  exitDurationMs?: number;
  lockScroll?: boolean;
  closeOnBackdropClick?: boolean;
  closeOnEscape?: boolean;
}

/**
 * Shared Portal overlay shell providing top-level `document.body` mounting,
 * iOS-safe reference-counted body scroll lock, Escape/backdrop dismissal,
 * and synchronized enter + exit animations.
 */
export const PortalOverlay: React.FC<PortalOverlayProps> = ({
  isOpen,
  onClose,
  children,
  backdropClassName = 'bg-black/50 backdrop-blur-[2px]',
  zIndexClass = 'z-[120]',
  containerClassName = 'flex items-center justify-center p-4',
  exitDurationMs = 170,
  lockScroll = true,
  closeOnBackdropClick = true,
  closeOnEscape = true,
}) => {
  const { isRendered, isClosing } = useAnimatedPresence(isOpen, exitDurationMs);

  useBodyScrollLock(lockScroll && isRendered);

  useEffect(() => {
    if (!isOpen || !closeOnEscape) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeOnEscape, onClose]);

  if (!isRendered) return null;

  const panelAnimClass = isClosing ? 'animate-modal-out' : 'animate-modal-in';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className={`fixed inset-0 ${zIndexClass} ${containerClassName} ${
        isClosing ? 'pointer-events-none' : ''
      }`}
      style={{ touchAction: 'none' }}
      onClick={(e) => {
        if (closeOnBackdropClick && !isClosing && e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none ${backdropClassName} ${
          isClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
        }`}
      />
      {children({ isClosing, panelAnimClass })}
    </div>,
    document.body
  );
};

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}

/**
 * Composable modal sheet: bottom slide-up on mobile, centered scale on desktop,
 * smooth enter & exit animations, portal-mounted, and Escape/backdrop dismissible.
 */
export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  children,
  maxWidth = 'max-w-lg',
}) => {
  return (
    <PortalOverlay
      isOpen={isOpen}
      onClose={onClose}
      zIndexClass="z-[200]"
      backdropClassName="bg-black/50 backdrop-blur-[2px]"
      containerClassName="flex items-end sm:items-center justify-center"
    >
      {({ panelAnimClass }) => (
        <div
          role="document"
          onClick={(e) => e.stopPropagation()}
          className={[
            'relative z-10 w-full flex flex-col [&>form]:flex [&>form]:flex-col [&>form]:flex-1 [&>form]:min-h-0 [&>form]:overflow-hidden',
            maxWidth,
            'bg-family-bg border border-family-accent/15 shadow-2xl',
            'rounded-t-2xl sm:rounded-2xl',
            'max-h-[92dvh] sm:max-h-[88dvh]',
            'overflow-hidden',
            panelAnimClass,
          ].join(' ')}
        >
          {children}
        </div>
      )}
    </PortalOverlay>
  );
};

// ── Composable sub-parts ──────────────────────────────────────────────

interface ModalHeaderProps {
  title: string;
  icon?: React.ReactNode;
  onClose: () => void;
  accentClass?: string;
}

export const ModalHeader: React.FC<ModalHeaderProps> = ({
  title,
  icon,
  onClose,
  accentClass = 'bg-family-accent/8',
}) => (
  <div className={`flex items-center justify-between px-5 py-4 border-b border-family-accent/10 shrink-0 ${accentClass}`}>
    <div className="flex items-center gap-2.5">
      {icon && <span>{icon}</span>}
      <h2 className="text-base font-bold text-family-text leading-snug">{title}</h2>
    </div>
    <button
      type="button"
      onClick={onClose}
      aria-label="Đóng"
      className="p-1.5 rounded-lg text-family-textMuted hover:text-family-text hover:bg-family-accent/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-family-accent cursor-pointer"
    >
      <X className="w-5 h-5" />
    </button>
  </div>
);

export const ModalBody: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div
    className={`flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4 ${className}`}
    style={{ WebkitOverflowScrolling: 'touch' } as React.CSSProperties}
  >
    {children}
  </div>
);

export const ModalFooter: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`flex items-center justify-end gap-3 px-5 py-4 border-t border-family-accent/10 shrink-0 ${className}`}>
    {children}
  </div>
);
