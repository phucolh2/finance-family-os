import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DecimalNumberInput } from './DecimalInput';

describe('DecimalNumberInput', () => {
  it('supports both dot and comma decimals and preserves partial draft until blur', () => {
    const onValueChange = vi.fn();
    render(
      <DecimalNumberInput
        aria-label="Lãi suất mục tiêu"
        value={5.5}
        onValueChange={onValueChange}
      />
    );

    const input = screen.getByLabelText<HTMLInputElement>('Lãi suất mục tiêu');
    expect(input.type).toBe('text');
    expect(input).toHaveAttribute('inputmode', 'decimal');

    fireEvent.change(input, { target: { value: '0,' } });
    expect(input.value).toBe('0,');

    fireEvent.change(input, { target: { value: '0,02' } });
    expect(onValueChange).toHaveBeenLastCalledWith(0.02, '0,02');

    fireEvent.change(input, { target: { value: '14.52' } });
    expect(onValueChange).toHaveBeenLastCalledWith(14.52, '14.52');

    fireEvent.blur(input);
    expect(input.value).toBe('5.5');
  });

  it('supports negative values when allowNegative is enabled', () => {
    const onValueChange = vi.fn();
    render(
      <DecimalNumberInput
        aria-label="Lãi lỗ"
        value={0}
        allowNegative
        onValueChange={onValueChange}
      />
    );

    const input = screen.getByLabelText<HTMLInputElement>('Lãi lỗ');
    fireEvent.change(input, { target: { value: '-10,5' } });
    expect(input.value).toBe('-10,5');
    expect(onValueChange).toHaveBeenLastCalledWith(-10.5, '-10,5');
  });
});
