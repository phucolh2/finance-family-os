import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { MoMDeltaBadge } from './MoMDeltaBadge';

describe('MoMDeltaBadge', () => {
  it('shows green upward delta for higher_good money increase', () => {
    render(
      <MoMDeltaBadge
        current={63}
        previous={59}
        prevLabel="T11/2026"
        formatKind="money"
        polarity="higher_good"
      />
    );
    const text = screen.getByText(/\+4 triệu/);
    expect(text).toBeInTheDocument();
    expect(text.closest('div')).toHaveClass('text-emerald-700');
  });

  it('shows green downward delta for lower_good expense decrease', () => {
    render(
      <MoMDeltaBadge
        current={50}
        previous={56.97}
        prevLabel="T11/2026"
        formatKind="money"
        polarity="lower_good"
      />
    );
    const text = screen.getByText(/-6\.97 triệu/);
    expect(text).toBeInTheDocument();
    expect(text.closest('div')).toHaveClass('text-emerald-700');
  });

  it('shows steady pill when change is below epsilon and handles null previous', () => {
    const { rerender } = render(
      <MoMDeltaBadge current={59} previous={59} prevLabel="T11/2026" />
    );
    expect(screen.getByText('Bằng T11/2026')).toBeInTheDocument();

    rerender(<MoMDeltaBadge current={59} previous={null} />);
    expect(screen.getByText('Tháng đầu tiên')).toBeInTheDocument();
  });
});
