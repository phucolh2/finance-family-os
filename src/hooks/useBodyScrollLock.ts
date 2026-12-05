import { useEffect } from 'react';

let lockCount = 0;
let savedScrollY = 0;
let savedOverflow = '';
let savedPosition = '';
let savedTop = '';
let savedWidth = '';

/**
 * Reference-counted iOS-safe body scroll lock.
 * Multiple overlays or nested modals can hold a lock safely without restoring
 * body scroll prematurely or leaving the page stuck locked on unmount.
 */
export function useBodyScrollLock(isLocked: boolean) {
  useEffect(() => {
    if (!isLocked) return;

    if (lockCount === 0) {
      savedScrollY = window.scrollY;
      savedOverflow = document.body.style.overflow;
      savedPosition = document.body.style.position;
      savedTop = document.body.style.top;
      savedWidth = document.body.style.width;

      document.body.style.overflow = 'hidden';
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.width = '100%';
    }
    lockCount += 1;

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = savedOverflow;
        document.body.style.position = savedPosition;
        document.body.style.top = savedTop;
        document.body.style.width = savedWidth;
        window.scrollTo(0, savedScrollY);
      }
    };
  }, [isLocked]);
}
