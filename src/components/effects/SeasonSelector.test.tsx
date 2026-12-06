import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SeasonSelectorButton } from './SeasonSelectorButton';
import { SeasonalEffectsOverlay } from './SeasonalEffectsOverlay';
import { SEASONAL_STORAGE_KEY, triggerSeasonalShower } from '../../utils/seasonalTheme';

const createMock2dContext = (clearRectSpy = vi.fn()) =>
  ({
    clearRect: clearRectSpy,
    setTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    lineCap: 'butt',
  }) as unknown as CanvasRenderingContext2D;

describe('SeasonSelectorButton and SeasonalEffectsOverlay', () => {
  beforeEach(() => {
    window.localStorage.removeItem(SEASONAL_STORAGE_KEY);
    document.documentElement.removeAttribute('data-season');
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(createMock2dContext());
  });

  it('opens Studio Mùa popover, switches seasons/intensities/pointerMagic, and cleans up on Off', () => {
    render(
      <>
        <SeasonSelectorButton />
        <SeasonalEffectsOverlay />
      </>
    );

    const trigger = screen.getByRole('button', { name: /Hiệu ứng Mùa/i });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: /Tùy chỉnh Hiệu ứng Mùa/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mùa Xuân/i }));
    expect(document.documentElement.getAttribute('data-season')).toBe('spring');
    expect(screen.getByTestId('seasonal-effects-canvas')).toHaveAttribute(
      'data-seasonal-overlay',
      'spring'
    );

    fireEvent.click(screen.getByRole('button', { name: /^Lễ hội$/i }));
    expect(screen.getByRole('button', { name: /^Lễ hội$/i }).className).toContain('bg-white');

    const pointerBtn = screen.getByRole('button', { name: /Chạm sáng:/i });
    expect(pointerBtn.textContent).toContain('Bật');
    fireEvent.click(pointerBtn);
    expect(pointerBtn.textContent).toContain('Tắt');

    fireEvent.click(screen.getByRole('button', { name: /^Tạm dừng$/i }));
    expect(screen.getByRole('button', { name: /^Tiếp tục$/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Tắt$/i }));
    expect(document.documentElement.hasAttribute('data-season')).toBe(false);
    expect(screen.queryByTestId('seasonal-effects-canvas')).not.toBeInTheDocument();
  });

  it('triggers seasonal burst shower safely and draws static paused frame cleanly', () => {
    const clearRectSpy = vi.fn();
    const mockCtx = createMock2dContext(clearRectSpy);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');

    window.localStorage.setItem(
      SEASONAL_STORAGE_KEY,
      JSON.stringify({ mode: 'winter', intensity: 'subtle', paused: true, pointerMagic: true })
    );

    render(<SeasonalEffectsOverlay />);
    expect(() => {
      triggerSeasonalShower({ x: 120, y: 120 });
    }).not.toThrow();

    expect(screen.getByTestId('seasonal-effects-canvas')).toHaveAttribute(
      'data-seasonal-overlay',
      'winter'
    );
    expect(clearRectSpy).toHaveBeenCalledTimes(1);
    expect(rafSpy).not.toHaveBeenCalled();
  });
});
