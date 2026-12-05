import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import { SEASON_METADATA, type SeasonId, type SeasonIntensity } from '../../utils/seasonalTheme';

interface SeasonalParticle {
  x: number;
  y: number;
  size: number;
  vy: number;
  vx: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rotation: number;
  rotSpeed: number;
  opacity: number;
  color: string;
  variant: number; // 0 = dot/primary, 1 = crystal/secondary
  pulsePhase: number;
}

const getParticleCount = (width: number, intensity: SeasonIntensity): number => {
  const isCompact = width < 640;
  if (intensity === 'lively') {
    return isCompact ? 28 : 44;
  }
  return isCompact ? 16 : 26;
};

const createParticle = (
  season: SeasonId,
  width: number,
  height: number,
  randomY: boolean
): SeasonalParticle => {
  const palette = SEASON_METADATA[season].particlePalette;
  const color = palette[Math.floor(Math.random() * palette.length)];
  const depth = Math.random(); // 0 (far) .. 1 (near)

  if (season === 'winter') {
    const isCrystal = Math.random() < 0.2;
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -12 - Math.random() * 24,
      size: isCrystal ? 4.2 + depth * 2.4 : 1.5 + depth * 2.1,
      vy: 18 + depth * 24,
      vx: -3 + Math.random() * 6,
      swayAmp: 8 + depth * 12,
      swayFreq: 0.45 + Math.random() * 0.45,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.55,
      opacity: 0.34 + depth * 0.36,
      color,
      variant: isCrystal ? 1 : 0,
      pulsePhase: Math.random() * Math.PI * 2,
    };
  }

  if (season === 'summer') {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : height + 12 + Math.random() * 24,
      size: 2.2 + depth * 2.8,
      vy: -(11 + depth * 15),
      vx: -6 + Math.random() * 12,
      swayAmp: 12 + depth * 14,
      swayFreq: 0.4 + Math.random() * 0.4,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: 0,
      rotSpeed: 0,
      opacity: 0.32 + depth * 0.42,
      color,
      variant: depth > 0.65 ? 1 : 0,
      pulsePhase: Math.random() * Math.PI * 2,
    };
  }

  if (season === 'spring') {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -14 - Math.random() * 28,
      size: 4.5 + depth * 3.5,
      vy: 22 + depth * 20,
      vx: 6 + Math.random() * 10,
      swayAmp: 14 + depth * 16,
      swayFreq: 0.6 + Math.random() * 0.5,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.1,
      opacity: 0.45 + depth * 0.35,
      color,
      variant: depth > 0.5 ? 1 : 0,
      pulsePhase: Math.random() * Math.PI * 2,
    };
  }

  // Autumn
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -16 - Math.random() * 28,
    size: 5.5 + depth * 4,
    vy: 24 + depth * 22,
    vx: 4 + Math.random() * 10,
    swayAmp: 18 + depth * 18,
    swayFreq: 0.55 + Math.random() * 0.45,
    swayPhase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.9,
    opacity: 0.45 + depth * 0.32,
    color,
    variant: depth > 0.5 ? 1 : 0,
    pulsePhase: Math.random() * Math.PI * 2,
  };
};

const drawCrystalFlake = (ctx: CanvasRenderingContext2D, r: number) => {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x2 = Math.cos(angle) * r;
    const y2 = Math.sin(angle) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);

    const bx = Math.cos(angle) * (r * 0.58);
    const by = Math.sin(angle) * (r * 0.58);
    const branchLen = r * 0.34;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle - 0.65) * branchLen, by + Math.sin(angle - 0.65) * branchLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle + 0.65) * branchLen, by + Math.sin(angle + 0.65) * branchLen);
  }
  ctx.lineWidth = 1.05;
  ctx.lineCap = 'round';
  ctx.stroke();
};

const drawSpringPetal = (ctx: CanvasRenderingContext2D, r: number, phase: number) => {
  const flutter = 0.55 + 0.45 * Math.cos(phase);
  ctx.scale(1, flutter);
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.85);
  ctx.bezierCurveTo(r * 0.72, -r * 0.6, r * 0.72, r * 0.45, 0, r * 0.9);
  ctx.bezierCurveTo(-r * 0.72, r * 0.45, -r * 0.72, -r * 0.6, 0, -r * 0.85);
  ctx.fill();
};

const drawAutumnLeaf = (ctx: CanvasRenderingContext2D, r: number, phase: number) => {
  const tilt = 0.6 + 0.4 * Math.sin(phase);
  ctx.scale(1, tilt);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.85, -r * 0.15, r * 0.42, r * 0.62);
  ctx.lineTo(0, r * 0.95);
  ctx.lineTo(-r * 0.42, r * 0.62);
  ctx.quadraticCurveTo(-r * 0.85, -r * 0.15, 0, -r);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.7);
  ctx.lineTo(0, r * 0.75);
  ctx.globalAlpha *= 0.45;
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = '#7c2d12';
  ctx.stroke();
};

const renderParticlesFrame = (
  ctx: CanvasRenderingContext2D,
  season: SeasonId,
  particles: SeasonalParticle[],
  width: number,
  height: number,
  timeSec: number
) => {
  ctx.clearRect(0, 0, width, height);

  for (const p of particles) {
    const renderX = p.x + Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp;

    ctx.save();
    ctx.translate(renderX, p.y);
    ctx.rotate(p.rotation);

    if (season === 'winter') {
      ctx.globalAlpha = p.opacity;
      if (p.variant === 1) {
        ctx.strokeStyle = p.color;
        drawCrystalFlake(ctx, p.size);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (season === 'summer') {
      // Smooth low-frequency glow (<0.5Hz) compliant with WCAG flash threshold
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.4 + p.pulsePhase));
      const alpha = p.opacity * pulse;
      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(0.85, alpha * 1.1);
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else if (season === 'spring') {
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      drawSpringPetal(ctx, p.size, timeSec * 1.6 + p.swayPhase);
    } else {
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      drawAutumnLeaf(ctx, p.size, timeSec * 1.3 + p.swayPhase);
    }

    ctx.restore();
  }
};

export const SeasonalEffectsOverlay: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { activeSeason, prefs, reducedMotion } = useSeasonalTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeSeason || typeof window === 'undefined') return;

    const ctx = (() => {
      try {
        return canvas.getContext('2d');
      } catch {
        return null;
      }
    })();
    if (!ctx) return;
    const drawCtx = ctx;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resizeCanvas = () => {
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      drawCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();

    const targetCount = getParticleCount(width, prefs.intensity);
    let particles: SeasonalParticle[] = Array.from({ length: targetCount }, () =>
      createParticle(activeSeason, width, height, true)
    );

    const isStaticMode = prefs.paused || reducedMotion;
    if (isStaticMode) {
      renderParticlesFrame(drawCtx, activeSeason, particles, width, height, 0);
      const handleStaticResize = () => {
        resizeCanvas();
        const nextCount = getParticleCount(width, prefs.intensity);
        particles = Array.from({ length: nextCount }, () =>
          createParticle(activeSeason, width, height, true)
        );
        renderParticlesFrame(drawCtx, activeSeason, particles, width, height, 0);
      };
      window.addEventListener('resize', handleStaticResize);
      return () => {
        window.removeEventListener('resize', handleStaticResize);
      };
    }

    let rafId: number | null = null;
    let lastTs = performance.now();
    let elapsedSec = 0;

    const tick = (now: number) => {
      if (document.visibilityState === 'hidden') {
        rafId = null;
        return;
      }

      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      elapsedSec += dt;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.rotSpeed * dt;

        const outBottom = activeSeason !== 'summer' && p.y > height + 24;
        const outTop = activeSeason === 'summer' && p.y < -24;
        const outSide = p.x < -36 || p.x > width + 36;

        if (outBottom || outTop || outSide) {
          particles[i] = createParticle(activeSeason, width, height, false);
        }
      }

      renderParticlesFrame(drawCtx, activeSeason, particles, width, height, elapsedSec);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId !== null || document.visibilityState === 'hidden') return;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') stopLoop();
      else startLoop();
    };

    const handleResize = () => {
      resizeCanvas();
      const needed = getParticleCount(width, prefs.intensity);
      if (particles.length !== needed) {
        particles = Array.from({ length: needed }, () =>
          createParticle(activeSeason, width, height, true)
        );
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('resize', handleResize);
    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeSeason, prefs.intensity, prefs.paused, reducedMotion]);

  if (!activeSeason || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <canvas
      ref={canvasRef}
      data-seasonal-overlay={activeSeason}
      data-testid="seasonal-effects-canvas"
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none z-[25] print:hidden"
    />,
    document.body
  );
};
