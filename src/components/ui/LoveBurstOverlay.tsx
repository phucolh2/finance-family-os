import React, { useState, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

type ParticleKind = 'heart' | 'sparkle' | 'diamond';

interface BurstParticle {
  id: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  rot: number;
  scale: number;
  delayMs: number;
  color: string;
  kind: ParticleKind;
}

const PARTICLE_VECTORS: Omit<BurstParticle, 'id' | 'x' | 'y'>[] = [
  { tx: -42, ty: -62, rot: -24, scale: 1.05, delayMs: 0, color: '#f43f5e', kind: 'heart' },
  { tx: 40, ty: -68, rot: 22, scale: 1.1, delayMs: 30, color: '#ec4899', kind: 'heart' },
  { tx: -18, ty: -82, rot: -12, scale: 0.95, delayMs: 50, color: '#f59e0b', kind: 'sparkle' },
  { tx: 22, ty: -86, rot: 18, scale: 0.9, delayMs: 40, color: '#6366f1', kind: 'diamond' },
  { tx: -62, ty: -38, rot: -35, scale: 0.85, delayMs: 70, color: '#fb7185', kind: 'heart' },
  { tx: 64, ty: -42, rot: 34, scale: 0.85, delayMs: 80, color: '#14b8a6', kind: 'diamond' },
  { tx: 2, ty: -96, rot: 6, scale: 1.15, delayMs: 20, color: '#e11d48', kind: 'heart' },
  { tx: -30, ty: -46, rot: -16, scale: 0.8, delayMs: 90, color: '#fbbf24', kind: 'sparkle' },
  { tx: 34, ty: -48, rot: 20, scale: 0.8, delayMs: 95, color: '#818cf8', kind: 'sparkle' },
];

/**
 * Triggers short (<1s) compositor-only celebratory bursts mixing family hearts
 * and 2027 spatial diamond sparkles. Skips animation cleanly under reduced motion.
 */
export function useLoveBurst() {
  const [particles, setParticles] = useState<BurstParticle[]>([]);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const triggerBurst = useCallback((origin?: { x: number; y: number } | HTMLElement | null) => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let x = window.innerWidth / 2;
    let y = window.innerHeight / 2;

    if (origin && 'x' in origin && (origin.x !== 0 || origin.y !== 0)) {
      x = origin.x;
      y = origin.y;
    } else if (origin && origin instanceof HTMLElement) {
      const rect = origin.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        x = rect.left + rect.width / 2;
        y = rect.top + rect.height / 2;
      }
    }

    const batchId = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const next: BurstParticle[] = PARTICLE_VECTORS.map((v, idx) => ({
      ...v,
      id: `${batchId}_${idx}`,
      x,
      y,
    }));

    setParticles((prev) => [...prev.slice(-27), ...next]);

    const timer = window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !p.id.startsWith(batchId)));
    }, 1050);
    timersRef.current.push(timer);
  }, []);

  return { particles, triggerBurst };
}

export const LoveBurstOverlay: React.FC<{ particles: BurstParticle[] }> = ({ particles }) => {
  if (particles.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[250] overflow-hidden"
    >
      {particles.map((p) => (
        <span
          key={p.id}
          className="love-burst-particle fixed top-0 left-0 will-change-transform"
          style={
            {
              left: `${p.x}px`,
              top: `${p.y}px`,
              color: p.color,
              '--tx': `${p.tx}px`,
              '--ty': `${p.ty}px`,
              '--rot': `${p.rot}deg`,
              '--p-scale': p.scale,
              animationDelay: `${p.delayMs}ms`,
            } as React.CSSProperties
          }
        >
          {p.kind === 'heart' && (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          )}
          {p.kind === 'sparkle' && (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z" />
            </svg>
          )}
          {p.kind === 'diamond' && (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <polygon points="12 2 22 12 12 22 2 12" />
            </svg>
          )}
        </span>
      ))}
    </div>,
    document.body
  );
};
