import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AmountInput } from './AmountInput';

describe('AmountInput', () => {
  it('supports 3 decimal places when entering million VND', () => {
    const onChangeMillion = vi.fn();
    render(
      <AmountInput
        label="Chi phí nhỏ"
        valueMillion={0.055}
        onChangeMillion={onChangeMillion}
      />
    );

    const input = screen.getByDisplayValue('0.055') as HTMLInputElement;
    expect(input).toBeInTheDocument();
    expect(screen.getByText('= 55 ngàn đồng')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '0.125' } });
    expect(onChangeMillion).toHaveBeenCalledWith(0.125, '0.125');
  });

  it('toggles between triệu and ngàn đồng cleanly and converts values accurately', () => {
    const onChangeMillion = vi.fn();
    render(
      <AmountInput
        label="Tiền điện"
        valueMillion={0.55}
        onChangeMillion={onChangeMillion}
      />
    );

    const toggleBtn = screen.getByRole('button', { name: /triệu/i });
    fireEvent.click(toggleBtn);

    expect(screen.getByRole('button', { name: /ngàn/i })).toBeInTheDocument();
    const input = screen.getByDisplayValue('550') as HTMLInputElement;
    expect(screen.getByText('= 0.55 triệu')).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '75' } });
    expect(onChangeMillion).toHaveBeenCalledWith(0.075, '0.075');
  });
});
