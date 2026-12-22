import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Input } from './Input';

describe('Input iOS decimal & integer keyboard compatibility', () => {
  it('renders type="text" + inputMode="decimal" for decimal numbers and normalizes English dot & Vietnamese comma without NaN', () => {
    const values: { raw: string; asNum: number }[] = [];
    render(
      <Input
        label="Lãi suất"
        type="number"
        step="0.1"
        value={5}
        onChange={(e) => {
          values.push({ raw: e.target.value, asNum: Number(e.target.value) });
        }}
      />
    );

    const input = screen.getByLabelText<HTMLInputElement>('Lãi suất');
    expect(input.type).toBe('text');
    expect(input).toHaveAttribute('inputmode', 'decimal');

    fireEvent.change(input, { target: { value: '0.' } });
    expect(input.value).toBe('0.');

    fireEvent.change(input, { target: { value: '0.25' } });
    expect(values[values.length - 1]).toEqual({ raw: '0.25', asNum: 0.25 });

    fireEvent.change(input, { target: { value: ',' } });
    expect(input.value).toBe(',');
    expect(values[values.length - 1]).toEqual({ raw: '0', asNum: 0 });

    fireEvent.change(input, { target: { value: '6,5' } });
    expect(input.value).toBe('6,5');
    expect(values[values.length - 1]).toEqual({ raw: '6.5', asNum: 6.5 });
  });

  it('uses inputMode="numeric" and integer sanitizer for date-part inputs (Tháng 1..12, Năm 2026..2060)', () => {
    const onMonthChange = vi.fn();
    render(
      <Input
        label="Tháng bắt đầu"
        type="number"
        min={1}
        max={12}
        value={12}
        onChange={(e) => onMonthChange(Number(e.target.value))}
      />
    );

    const monthInput = screen.getByLabelText<HTMLInputElement>('Tháng bắt đầu');
    expect(monthInput.type).toBe('text');
    expect(monthInput).toHaveAttribute('inputmode', 'numeric');

    fireEvent.change(monthInput, { target: { value: '12.5' } });
    expect(monthInput.value).toBe('125');
  });

  it('keeps 0..100 percentage fields in decimal mode so percentages like 12.5% still work', () => {
    render(
      <Input
        label="Tỷ lệ"
        type="number"
        min={0}
        max={100}
        value={12.5}
        onChange={vi.fn()}
      />
    );

    const pctInput = screen.getByLabelText<HTMLInputElement>('Tỷ lệ');
    expect(pctInput.type).toBe('text');
    expect(pctInput).toHaveAttribute('inputmode', 'decimal');
  });
});
