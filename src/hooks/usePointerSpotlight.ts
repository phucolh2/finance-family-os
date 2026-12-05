import { useCallback } from 'react';
import type React from 'react';

const canHoverAndMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: hover)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Lightweight 2027 spatial spotlight handlers for `.spot-surface` containers.
 * Updates CSS custom properties directly on the target node without triggering React re-renders.
 */
export function usePointerSpotlight<T extends HTMLElement = HTMLElement>() {
  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    if (e.pointerType === 'touch' || !canHoverAndMotion()) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);
    el.style.setProperty('--spot-o', '1');
  }, []);

  const onPointerLeave = useCallback((e: React.PointerEvent<T>) => {
    e.currentTarget.style.setProperty('--spot-o', '0');
  }, []);

  return { onPointerMove, onPointerLeave };
}
