import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSeasonalTheme } from '../../hooks/useSeasonalTheme';
import {
  SEASONAL_BURST_EVENT,
  SEASON_METADATA,
  type SeasonId,
  type SeasonIntensity,
} from '../../utils/seasonalTheme';

interface SeasonalParticle {
  x: number;
  y: number;
  size: number;
  vy: number;
  vx: number;
  pushVx: number;
  pushVy: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rotation: number;
  rotSpeed: number;
  opacity: number;
  color: string;
  variant: number; // 0: primary dot/petal, 1: ornate hero crystal/blossom/leaf, 2: 4-pt sparkle, 3: bokeh orb
  pulsePhase: number;
  temporary?: boolean;
  life?: number;
  maxLife?: number;
}

interface ClickRipple {
  x: number;
  y: number;
  age: number;
  duration: number;
  color: string;
}

const getParticleCount = (width: number, intensity: SeasonIntensity): number => {
  const isCompact = width < 640;
  if (intensity === 'festive') return isCompact ? 38 : 64;
  if (intensity === 'lively') return isCompact ? 26 : 44;
  return isCompact ? 16 : 26;
};

const createParticle = (
  season: SeasonId,
  width: number,
  height: number,
  randomY: boolean,
  temporary = false,
  spawnOrigin?: { x: number; y: number }
): SeasonalParticle => {
  const meta = SEASON_METADATA[season];
  const palette = meta.particlePalette;
  const accents = meta.accentPalette;
  const depth = Math.random();
  const roll = Math.random();

  // Variant distribution: rich mix without visual noise
  let variant = 0;
  if (roll < 0.14) variant = 3; // soft bokeh
  else if (roll < 0.30) variant = 2; // 4-point star glint
  else if (roll < 0.52) variant = 1; // ornate crystal / 5-petal flower / maple leaf

  const color =
    variant === 2 && Math.random() < 0.45
      ? accents[Math.floor(Math.random() * accents.length)]
      : palette[Math.floor(Math.random() * palette.length)];

  const startX = spawnOrigin
    ? spawnOrigin.x + (Math.random() - 0.5) * Math.min(280, width * 0.45)
    : Math.random() * width;
  const startY = spawnOrigin
    ? spawnOrigin.y + (Math.random() - 0.5) * 60
    : randomY
      ? Math.random() * height
      : season === 'summer'
        ? height + 14 + Math.random() * 28
        : -16 - Math.random() * 28;

  if (season === 'winter') {
    const isHero = variant === 1;
    const isBokeh = variant === 3;
    return {
      x: startX,
      y: startY,
      size: isBokeh ? 6 + depth * 7 : isHero ? 4.8 + depth * 3.6 : 1.7 + depth * 2.2,
      vy: (temporary ? 38 : 19) + depth * 28,
      vx: spawnOrigin ? (Math.random() - 0.5) * 80 : -4 + Math.random() * 8,
      pushVx: 0,
      pushVy: 0,
      swayAmp: 8 + depth * 13,
      swayFreq: 0.45 + Math.random() * 0.45,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.75,
      opacity: isBokeh ? 0.11 + depth * 0.09 : 0.38 + depth * 0.42,
      color,
      variant,
      pulsePhase: Math.random() * Math.PI * 2,
      temporary,
      life: 0,
      maxLife: temporary ? 3.2 + Math.random() * 1.4 : undefined,
    };
  }

  if (season === 'summer') {
    return {
      x: startX,
      y: startY,
      size: variant === 3 ? 6 + depth * 6 : 2.3 + depth * 3.1,
      vy: -(12 + depth * 18) - (temporary ? 16 : 0),
      vx: spawnOrigin ? (Math.random() - 0.5) * 70 : -7 + Math.random() * 14,
      pushVx: 0,
      pushVy: 0,
      swayAmp: 12 + depth * 16,
      swayFreq: 0.4 + Math.random() * 0.45,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.5,
      opacity: variant === 3 ? 0.14 + depth * 0.12 : 0.38 + depth * 0.45,
      color,
      variant,
      pulsePhase: Math.random() * Math.PI * 2,
      temporary,
      life: 0,
      maxLife: temporary ? 3.1 + Math.random() * 1.2 : undefined,
    };
  }

  if (season === 'spring') {
    return {
      x: startX,
      y: startY,
      size: variant === 3 ? 6 + depth * 6 : 4.5 + depth * 4.2,
      vy: (temporary ? 34 : 21) + depth * 22,
      vx: spawnOrigin ? (Math.random() - 0.5) * 75 : 5 + Math.random() * 12,
      pushVx: 0,
      pushVy: 0,
      swayAmp: 14 + depth * 18,
      swayFreq: 0.55 + Math.random() * 0.5,
      swayPhase: Math.random() * Math.PI * 2,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 1.15,
      opacity: variant === 3 ? 0.14 + depth * 0.1 : 0.48 + depth * 0.36,
      color,
      variant,
      pulsePhase: Math.random() * Math.PI * 2,
      temporary,
      life: 0,
      maxLife: temporary ? 3.2 + Math.random() * 1.4 : undefined,
    };
  }

  // Autumn
  return {
    x: startX,
    y: startY,
    size: variant === 3 ? 6 + depth * 6 : 5.4 + depth * 4.5,
    vy: (temporary ? 34 : 22) + depth * 24,
    vx: spawnOrigin ? (Math.random() - 0.5) * 70 : 4 + Math.random() * 11,
    pushVx: 0,
    pushVy: 0,
    swayAmp: 16 + depth * 18,
    swayFreq: 0.5 + Math.random() * 0.45,
    swayPhase: Math.random() * Math.PI * 2,
    rotation: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.95,
    opacity: variant === 3 ? 0.14 + depth * 0.1 : 0.48 + depth * 0.34,
    color,
    variant,
    pulsePhase: Math.random() * Math.PI * 2,
    temporary,
    life: 0,
    maxLife: temporary ? 3.2 + Math.random() * 1.4 : undefined,
  };
};

const drawFourPointStar = (ctx: CanvasRenderingContext2D, r: number) => {
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.fill();
};

const drawCrystalFlake = (ctx: CanvasRenderingContext2D, r: number) => {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const x2 = Math.cos(angle) * r;
    const y2 = Math.sin(angle) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(x2, y2);

    const bx = Math.cos(angle) * (r * 0.56);
    const by = Math.sin(angle) * (r * 0.56);
    const branchLen = r * 0.36;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle - 0.65) * branchLen, by + Math.sin(angle - 0.65) * branchLen);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(angle + 0.65) * branchLen, by + Math.sin(angle + 0.65) * branchLen);
  }
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
};

const drawFivePetalFlower = (ctx: CanvasRenderingContext2D, r: number) => {
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 5);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.52, r * 0.32, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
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

const drawMapleLeaf = (ctx: CanvasRenderingContext2D, r: number, phase: number) => {
  const tilt = 0.62 + 0.38 * Math.sin(phase);
  ctx.scale(1, tilt);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.25, -r * 0.32);
  ctx.lineTo(r * 0.95, -r * 0.22);
  ctx.lineTo(r * 0.42, r * 0.18);
  ctx.lineTo(r * 0.68, r * 0.78);
  ctx.lineTo(0, r * 0.45);
  ctx.lineTo(-r * 0.68, r * 0.78);
  ctx.lineTo(-r * 0.42, r * 0.18);
  ctx.lineTo(-r * 0.95, -r * 0.22);
  ctx.lineTo(-r * 0.25, -r * 0.32);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -r * 0.65);
  ctx.lineTo(0, r * 0.72);
  ctx.globalAlpha *= 0.45;
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = '#7c2d12';
  ctx.stroke();
};

const renderParticlesFrame = (
  ctx: CanvasRenderingContext2D,
  season: SeasonId,
  particles: SeasonalParticle[],
  ripples: ClickRipple[],
  width: number,
  height: number,
  timeSec: number
) => {
  ctx.clearRect(0, 0, width, height);

  // Subtle interactive click ripples (expanding spatial rings)
  for (const r of ripples) {
    const progress = Math.min(1, r.age / r.duration);
    const radius = 8 + progress * 46;
    const alpha = (1 - progress) * 0.42;
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of particles) {
    const renderX = p.x + Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp;
    const lifeFade =
      p.temporary && p.maxLife && p.life !== undefined
        ? Math.max(0, 1 - Math.pow(p.life / p.maxLife, 2))
        : 1;
    const effectiveOpacity = p.opacity * lifeFade;
    if (effectiveOpacity <= 0.01) continue;

    ctx.save();
    ctx.translate(renderX, p.y);
    ctx.rotate(p.rotation);

    if (p.variant === 3) {
      // Soft atmospheric bokeh sphere
      ctx.globalAlpha = effectiveOpacity;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.variant === 2) {
      // Gently pulsing 4-point spatial glint (<0.4Hz safe oscillation)
      const shimmer = 0.65 + 0.35 * Math.sin(timeSec * 2 + p.pulsePhase);
      ctx.globalAlpha = effectiveOpacity * shimmer;
      ctx.fillStyle = p.color;
      drawFourPointStar(ctx, Math.max(3.2, p.size * 1.45));
    } else if (season === 'winter') {
      ctx.globalAlpha = effectiveOpacity;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;
      if (p.variant === 1) {
        drawCrystalFlake(ctx, p.size);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (season === 'summer') {
      const pulse = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(timeSec * 1.4 + p.pulsePhase));
      const alpha = effectiveOpacity * pulse;
      ctx.globalAlpha = alpha * 0.28;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = Math.min(0.88, alpha * 1.15);
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    } else if (season === 'spring') {
      ctx.globalAlpha = effectiveOpacity;
      ctx.fillStyle = p.color;
      if (p.variant === 1) {
        drawFivePetalFlower(ctx, p.size * 1.15);
      } else {
        drawSpringPetal(ctx, p.size, timeSec * 1.6 + p.swayPhase);
      }
    } else {
      ctx.globalAlpha = effectiveOpacity;
      ctx.fillStyle = p.color;
      drawMapleLeaf(ctx, p.size, timeSec * 1.2 + p.swayPhase);
    }

    ctx.restore();
  }
};

const SeasonalDecorBackdrop: React.FC<{ season: SeasonId; paused: boolean }> = ({
  season,
  paused,
}) => {
  const meta = SEASON_METADATA[season];

  return (
    <div
      data-seasonal-decor={season}
      data-season-paused={paused ? 'true' : 'false'}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[18] overflow-hidden print:hidden"
    >
      {/* 2027 Top Aurora Ribbon */}
      <div
        className={`seasonal-aurora-drift absolute -top-12 inset-x-[-10%] h-40 rounded-full blur-3xl bg-gradient-to-r ${meta.auroraGradient} opacity-60`}
      />

      {/* Top-Left Bespoke Seasonal Vignette */}
      <div className="seasonal-sway-gentle absolute top-11 left-0 w-32 sm:w-44 h-28 opacity-75">
        {season === 'winter' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <path d="M0 10 Q 52 38, 128 18" fill="none" stroke="#93c5fd" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
            <circle cx="30" cy="24" r="3" fill="#fbbf24" className="seasonal-twinkle-calm" />
            <circle cx="68" cy="31" r="2.5" fill="#7dd3fc" className="seasonal-twinkle-calm" style={{ animationDelay: '1.2s' }} />
            <circle cx="104" cy="24" r="3.2" fill="#f59e0b" className="seasonal-twinkle-calm" style={{ animationDelay: '2.4s' }} />
            <g transform="translate(46, 56)" stroke="#60a5fa" strokeWidth="1.3" strokeLinecap="round" opacity="0.8">
              <line x1="0" y1="-11" x2="0" y2="11" />
              <line x1="-9.5" y1="-5.5" x2="9.5" y2="5.5" />
              <line x1="-9.5" y1="5.5" x2="9.5" y2="-5.5" />
            </g>
          </svg>
        )}
        {season === 'spring' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <path d="M-8 14 Q 64 26, 132 10" fill="none" stroke="#a16207" strokeWidth="1.8" opacity="0.45" />
            <g transform="translate(36, 22)" opacity="0.85">
              <circle cx="0" cy="-6" r="4.5" fill="#fda4af" />
              <circle cx="5.7" cy="-1.8" r="4.5" fill="#fda4af" />
              <circle cx="3.5" cy="4.8" r="4.5" fill="#fb7185" />
              <circle cx="-3.5" cy="4.8" r="4.5" fill="#fda4af" />
              <circle cx="-5.7" cy="-1.8" r="4.5" fill="#fda4af" />
              <circle cx="0" cy="0" r="2.5" fill="#fbbf24" />
            </g>
            <g transform="translate(88, 18)" opacity="0.8">
              <rect x="-5" y="4" width="10" height="14" rx="4" fill="#f43f5e" />
              <line x1="0" y1="0" x2="0" y2="4" stroke="#d97706" strokeWidth="1.2" />
              <line x1="0" y1="18" x2="0" y2="26" stroke="#fbbf24" strokeWidth="1.4" />
            </g>
          </svg>
        )}
        {season === 'summer' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <circle cx="28" cy="24" r="22" fill="#fde68a" opacity="0.42" />
            <circle cx="28" cy="24" r="11" fill="#fbbf24" opacity="0.55" className="seasonal-twinkle-calm" />
            <circle cx="72" cy="36" r="3" fill="#2dd4bf" className="seasonal-twinkle-calm" style={{ animationDelay: '1.5s' }} />
          </svg>
        )}
        {season === 'autumn' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <path d="M-8 12 Q 60 32, 125 14" fill="none" stroke="#b45309" strokeWidth="1.4" opacity="0.45" />
            <polygon points="36,16 42,24 36,34 30,24" fill="#ea580c" opacity="0.72" />
            <polygon points="78,22 83,29 78,37 73,29" fill="#f59e0b" opacity="0.75" />
          </svg>
        )}
      </div>

      {/* Top-Right Mirror Seasonal Vignette */}
      <div className="seasonal-sway-gentle hidden sm:block absolute top-11 right-0 w-44 h-28 opacity-75">
        {season === 'winter' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <path d="M52 16 Q 116 36, 184 10" fill="none" stroke="#a5b4fc" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
            <circle cx="88" cy="26" r="2.8" fill="#fbbf24" className="seasonal-twinkle-calm" style={{ animationDelay: '0.8s' }} />
            <circle cx="136" cy="28" r="3.2" fill="#7dd3fc" className="seasonal-twinkle-calm" style={{ animationDelay: '2.1s' }} />
            <g transform="translate(148, 52)" stroke="#818cf8" strokeWidth="1.3" strokeLinecap="round" opacity="0.75">
              <line x1="0" y1="-9" x2="0" y2="9" />
              <line x1="-8" y1="0" x2="8" y2="0" />
              <line x1="-6" y1="-6" x2="6" y2="6" />
              <line x1="-6" y1="6" x2="6" y2="-6" />
            </g>
          </svg>
        )}
        {season === 'spring' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <path d="M48 12 Q 118 28, 188 14" fill="none" stroke="#a16207" strokeWidth="1.6" opacity="0.4" />
            <g transform="translate(142, 24)" opacity="0.88">
              <circle cx="0" cy="-5.5" r="4" fill="#fde047" />
              <circle cx="5.2" cy="-1.6" r="4" fill="#facc15" />
              <circle cx="3.2" cy="4.4" r="4" fill="#fde047" />
              <circle cx="-3.2" cy="4.4" r="4" fill="#facc15" />
              <circle cx="-5.2" cy="-1.6" r="4" fill="#fde047" />
              <circle cx="0" cy="0" r="2.2" fill="#f97316" />
            </g>
          </svg>
        )}
        {season === 'summer' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <polygon points="132,14 140,26 132,38 124,26" fill="#2dd4bf" opacity="0.35" className="seasonal-twinkle-calm" />
            <circle cx="102" cy="24" r="3" fill="#38bdf8" className="seasonal-twinkle-calm" style={{ animationDelay: '1.1s' }} />
          </svg>
        )}
        {season === 'autumn' && (
          <svg viewBox="0 0 180 120" className="w-full h-full">
            <circle cx="142" cy="30" r="16" fill="#fde68a" opacity="0.45" />
            <polygon points="104,22 109,30 104,38 99,30" fill="#e11d48" opacity="0.6" />
          </svg>
        )}
      </div>

      {/* Subtle Bottom Horizon Mist */}
      <div
        className={`absolute bottom-0 inset-x-0 h-10 bg-gradient-to-t ${
          season === 'winter'
            ? 'from-sky-100/50 via-indigo-50/20'
            : season === 'spring'
              ? 'from-rose-100/45 via-amber-50/20'
              : season === 'summer'
                ? 'from-amber-100/45 via-teal-50/20'
                : 'from-orange-100/45 via-amber-50/20'
        } to-transparent`}
      />
    </div>
  );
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
    const ripples: ClickRipple[] = [];

    const isStaticMode = prefs.paused || reducedMotion;
    if (isStaticMode) {
      renderParticlesFrame(drawCtx, activeSeason, particles, ripples, width, height, 0);
      const handleStaticResize = () => {
        resizeCanvas();
        const nextCount = getParticleCount(width, prefs.intensity);
        particles = Array.from({ length: nextCount }, () =>
          createParticle(activeSeason, width, height, true)
        );
        renderParticlesFrame(drawCtx, activeSeason, particles, ripples, width, height, 0);
      };
      window.addEventListener('resize', handleStaticResize);
      return () => {
        window.removeEventListener('resize', handleStaticResize);
      };
    }

    let pointerX = -9999;
    let pointerY = -9999;
    let pointerActive = false;

    const handlePointerMove = (e: PointerEvent) => {
      if (!prefs.pointerMagic) return;
      pointerX = e.clientX;
      pointerY = e.clientY;
      pointerActive = true;
    };

    const spawnTapRippleAndSparkles = (x: number, y: number) => {
      const palette = SEASON_METADATA[activeSeason].particlePalette;
      const accent = SEASON_METADATA[activeSeason].accentPalette;
      ripples.push({
        x,
        y,
        age: 0,
        duration: 0.72,
        color: accent[0] || palette[0],
      });
      if (ripples.length > 8) ripples.shift();

      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i) / 6 + Math.random() * 0.4;
        const speed = 42 + Math.random() * 52;
        const spark = createParticle(activeSeason, width, height, false, true, { x, y });
        spark.x = x;
        spark.y = y;
        spark.vx = Math.cos(angle) * speed;
        spark.vy = Math.sin(angle) * speed - 18;
        spark.variant = i % 2 === 0 ? 2 : 1;
        spark.maxLife = 1.15;
        particles.push(spark);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!prefs.pointerMagic) return;
      spawnTapRippleAndSparkles(e.clientX, e.clientY);
    };

    const handleSeasonalBurst = (e: Event) => {
      const detail = (e as CustomEvent<{ x?: number; y?: number } | undefined>).detail;
      const origin =
        detail && typeof detail.x === 'number' && typeof detail.y === 'number'
          ? { x: detail.x, y: detail.y }
          : undefined;
      for (let i = 0; i < 24; i++) {
        particles.push(createParticle(activeSeason, width, height, false, true, origin));
      }
      if (origin) {
        spawnTapRippleAndSparkles(origin.x, origin.y);
      }
      if (particles.length > 140) {
        particles = particles.slice(-140);
      }
    };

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

      // Advance tap ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age >= ripples[i].duration) {
          ripples.splice(i, 1);
        }
      }

      // Advance particles + subtle pointer breeze deflection
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        if (p.temporary) {
          p.life = (p.life ?? 0) + dt;
          if (p.maxLife && p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }
        }

        if (prefs.pointerMagic && pointerActive && p.variant !== 3) {
          const dx = p.x - pointerX;
          const dy = p.y - pointerY;
          const distSq = dx * dx + dy * dy;
          const radius = 115;
          if (distSq > 1 && distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            const force = ((radius - dist) / radius) * 165 * dt;
            p.pushVx += (dx / dist) * force;
            p.pushVy += (dy / dist) * force;
          }
        }

        p.pushVx *= 0.92;
        p.pushVy *= 0.92;
        p.x += (p.vx + p.pushVx) * dt;
        p.y += (p.vy + p.pushVy) * dt;
        p.rotation += p.rotSpeed * dt;

        if (!p.temporary) {
          const outBottom = activeSeason !== 'summer' && p.y > height + 28;
          const outTop = activeSeason === 'summer' && p.y < -28;
          const outSide = p.x < -42 || p.x > width + 42;
          if (outBottom || outTop || outSide) {
            particles[i] = createParticle(activeSeason, width, height, false);
          }
        }
      }

      renderParticlesFrame(drawCtx, activeSeason, particles, ripples, width, height, elapsedSec);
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
      const persistent = particles.filter((p) => !p.temporary);
      const temporaryList = particles.filter((p) => p.temporary);
      if (persistent.length !== needed) {
        particles = [
          ...Array.from({ length: needed }, () => createParticle(activeSeason, width, height, true)),
          ...temporaryList,
        ];
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener(SEASONAL_BURST_EVENT, handleSeasonalBurst);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('resize', handleResize);
    startLoop();

    return () => {
      stopLoop();
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener(SEASONAL_BURST_EVENT, handleSeasonalBurst);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeSeason, prefs.intensity, prefs.paused, prefs.pointerMagic, reducedMotion]);

  if (!activeSeason || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      <SeasonalDecorBackdrop season={activeSeason} paused={prefs.paused || reducedMotion} />
      <canvas
        ref={canvasRef}
        data-seasonal-overlay={activeSeason}
        data-testid="seasonal-effects-canvas"
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-[25] print:hidden"
      />
    </>,
    document.body
  );
};
