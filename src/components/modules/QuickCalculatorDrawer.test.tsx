import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QuickCalculatorHeaderButton } from './QuickCalculatorDrawer';
import { useAppContext } from '../../context/AppContext';
import { DEFAULT_ASSUMPTIONS, DEFAULT_FAMILY_PROFILE } from '../../data/defaultInputs';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('QuickCalculatorDrawer', () => {
  const mockWriteText = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: mockWriteText },
      configurable: true,
    });
    (useAppContext as any).mockReturnValue({
      state: {
        profile: DEFAULT_FAMILY_PROFILE,
        assumptions: DEFAULT_ASSUMPTIONS,
        incomeSchedule: [{ id: 'inc1', effectiveMonth: 12, effectiveYear: 2026, incomeMonthly: 80 }],
        resolvedMonthlyDbMap: {
          '2026-12': { income: 80, periodKey: '2026-12' },
        },
      },
      selectedPeriodKey: '2026-12',
    });
  });

  it('evaluates Vietnamese bill shorthands and copies 3-decimal million result to clipboard', async () => {
    render(<QuickCalculatorHeaderButton />);

    fireEvent.click(screen.getByRole('button', { name: /Mở máy tính nhanh/i }));
    const input = screen.getByLabelText('Biểu thức tính toán');
    fireEvent.change(input, { target: { value: '(450k + 320k) / 2' } });

    expect(screen.getByTestId('calc-million-result')).toHaveTextContent('0.385 triệu');

    const copyBtn = screen.getByRole('button', { name: /Copy số \(0\.385\)/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(mockWriteText).toHaveBeenCalledWith('0.385');
    });
    expect(screen.getByRole('status')).toHaveTextContent(/0\.385/);
  });

  it('switches to % Thu nhập and Vàng · Lãi tabs and computes read-only conversions', () => {
    render(<QuickCalculatorHeaderButton />);
    fireEvent.click(screen.getByRole('button', { name: /Mở máy tính nhanh/i }));

    fireEvent.click(screen.getByRole('button', { name: /% Thu nhập/i }));
    expect(screen.getByText(/% của 80 triệu/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy số \(8\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Vàng · Lãi/i }));
    expect(screen.getByText(/85 triệu/i)).toBeInTheDocument();
  });

  it('preserves previous tab, expression, and unit state after closing and reopening', () => {
    render(<QuickCalculatorHeaderButton />);

    // Open calculator, type expression in Ngàn (k), switch to % Thu nhập
    fireEvent.click(screen.getByRole('button', { name: /Mở máy tính nhanh/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Ngàn (k)' }));
    fireEvent.change(screen.getByLabelText('Biểu thức tính toán'), { target: { value: '450 + 320' } });
    expect(screen.getByTestId('calc-million-result')).toHaveTextContent('0.77 triệu');
    fireEvent.click(screen.getByRole('button', { name: /% Thu nhập/i }));

    // Close dialog completely (unmounts modal)
    fireEvent.click(screen.getByRole('button', { name: /Đóng máy tính nhanh/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Reopen dialog and verify state matches previous state
    fireEvent.click(screen.getByRole('button', { name: /Mở máy tính nhanh/i }));
    expect(screen.getByText(/% của 80 triệu/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tính & Copy/i }));
    expect(screen.getByLabelText('Biểu thức tính toán')).toHaveValue('450 + 320');
    expect(screen.getByTestId('calc-million-result')).toHaveTextContent('0.77 triệu');
  });

  it('supports one-tap tactile keypad buttons on touch devices without forcing focus onto the text input', () => {
    vi.useFakeTimers();
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      render(<QuickCalculatorHeaderButton />);
      fireEvent.click(screen.getByRole('button', { name: /Mở máy tính nhanh/i }));
      vi.advanceTimersByTime(100);

      const exprInput = screen.getByLabelText('Biểu thức tính toán');
      expect(document.activeElement).not.toBe(exprInput);

      fireEvent.click(screen.getByRole('button', { name: '4' }));
      fireEvent.click(screen.getByRole('button', { name: '5' }));
      fireEvent.click(screen.getByRole('button', { name: '0' }));
      fireEvent.click(screen.getByRole('button', { name: /k \(×10⁻³\)/i }));
      fireEvent.click(screen.getByRole('button', { name: '+' }));
      fireEvent.click(screen.getByRole('button', { name: '1' }));
      fireEvent.click(screen.getByRole('button', { name: '0' }));
      fireEvent.click(screen.getByRole('button', { name: '0' }));
      fireEvent.click(screen.getByRole('button', { name: /k \(×10⁻³\)/i }));

      expect(screen.getByTestId('calc-million-result')).toHaveTextContent('0.55 triệu');
    } finally {
      window.matchMedia = originalMatchMedia;
      vi.useRealTimers();
    }
  });
});
