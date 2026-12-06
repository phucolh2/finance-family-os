import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AmountInput } from './AmountInput';

describe('AmountInput', () => {
  it('supports 3 decimal places when entering million VND without thousand toggle', () => {
    const onChangeMillion = vi.fn();
    render(
      <AmountInput
        label="Chi phí nhỏ"
        valueMillion={0.055}
        onChangeMillion={onChangeMillion}
      />
    );

    const input = screen.getByDisplayValue('0.055');
    expect(input).toBeInTheDocument();
    expect(screen.getByText('triệu')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /ngàn/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/ngàn đồng/i)).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: '0.125' } });
    expect(onChangeMillion).toHaveBeenCalledWith(0.125, '0.125');
  });

  it('clears draft safely when user empties the input', () => {
    const onChangeMillion = vi.fn();
    render(
      <AmountInput
        label="Tiền điện"
        valueMillion={0.55}
        onChangeMillion={onChangeMillion}
      />
    );

    const input = screen.getByDisplayValue('0.55');
    fireEvent.change(input, { target: { value: '' } });
    expect(onChangeMillion).toHaveBeenCalledWith(0, '');
  });
});
