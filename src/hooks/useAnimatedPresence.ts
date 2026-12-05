import { useEffect, useState } from 'react';

/**
 * Delays unmounting of an overlay while its CSS exit animation finishes.
 * Synchronously active on open (`isOpen || shouldRender`) so tests & DOM
 * interactions see the overlay immediately with zero frame delay.
 */
export function useAnimatedPresence(isOpen: boolean, exitDurationMs = 170) {
  const [shouldRender, setShouldRender] = useState(isOpen);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      return;
    }
    if (!shouldRender) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const delay = prefersReduced ? 100 : exitDurationMs;
    const timer = window.setTimeout(() => setShouldRender(false), delay);
    return () => window.clearTimeout(timer);
  }, [isOpen, shouldRender, exitDurationMs]);

  const isRendered = isOpen || shouldRender;
  const isClosing = !isOpen && shouldRender;

  return { isRendered, isClosing };
}
