import { describe, it, expect } from 'vitest';
import {
  roundRatio,
  isValidBase,
  percentToAmount,
  amountToPercent,
  roundAmount,
  roundMillion,
  thousandToMillion,
  millionToThousand,
  parseNonNegativeDecimal,
  parseDecimalInput,
  sanitizeDecimalDraft,
  sanitizeIntegerDraft,
  normalizeDecimalDraftForCaller,
} from './budgetAmount';

describe('budgetAmount', () => {
  it('percentToAmount matches budgetEngine formula (base * pct / 100)', () => {
    expect(percentToAmount(2.2, 80)).toBeCloseTo(1.76, 5);
    expect(percentToAmount(100, 80)).toBe(80);
    expect(percentToAmount(0, 80)).toBe(0);
  });

  it('amountToPercent preserves high precision so amount round-trips accurately', () => {
    expect(amountToPercent(1.5, 80)).toBe(1.875);
    expect(amountToPercent(8, 80)).toBe(10);
    expect(amountToPercent(80, 80)).toBe(100);
  });

  it('round-trip amount -> percent -> amount is exact even on large bases like 489.82', () => {
    for (const amount of [0.5, 1.5, 1.76, 3.33, 12.34, 64, 79.99]) {
      const back80 = percentToAmount(amountToPercent(amount, 80), 80);
      expect(back80).toBeCloseTo(amount, 10);
    }
    for (const amount of [0.15, 0.69, 1.08, 1.3, 1.5, 44.5, 44.525, 97.6, 343.6]) {
      const backReal = percentToAmount(amountToPercent(amount, 489.82), 489.82);
      expect(backReal).toBeCloseTo(amount, 10);
    }
  });

  it('clamps to 0..100 and never returns NaN/Infinity for invalid input', () => {
    expect(amountToPercent(200, 80)).toBe(100);
    expect(amountToPercent(-5, 80)).toBe(0);
    expect(amountToPercent(10, 0)).toBe(0);
    expect(amountToPercent(10, -3)).toBe(0);
    expect(amountToPercent(10, NaN)).toBe(0);
    expect(amountToPercent(NaN, 80)).toBe(0);
    expect(percentToAmount(10, 0)).toBe(0);
    expect(percentToAmount(NaN, 80)).toBe(0);
  });

  it('isValidBase only accepts positive finite numbers', () => {
    expect(isValidBase(80)).toBe(true);
    expect(isValidBase(0)).toBe(false);
    expect(isValidBase(-1)).toBe(false);
    expect(isValidBase(undefined)).toBe(false);
    expect(isValidBase(null)).toBe(false);
    expect(isValidBase(Infinity)).toBe(false);
  });

  it('rounding helpers keep 2 decimals and are safe on bad input', () => {
    expect(roundRatio(1.8749)).toBe(1.87);
    expect(roundRatio(NaN)).toBe(0);
    expect(roundAmount(1.756)).toBe(1.76);
    expect(roundAmount(Infinity)).toBe(0);
  });

  it('supports 3 decimal places in million and lossless thousand <-> million conversion', () => {
    expect(roundMillion(0.055)).toBe(0.055);
    expect(roundMillion(12.4654)).toBe(12.465);
    expect(roundMillion(0.001)).toBe(0.001);
    expect(thousandToMillion(55)).toBe(0.055);
    expect(thousandToMillion(12465)).toBe(12.465);
    expect(millionToThousand(0.055)).toBe(55);
    // Floating-point edge: 0.057 * 1000 === 56.99999999999999 in JS
    expect(millionToThousand(0.057)).toBe(57);
    expect(parseNonNegativeDecimal('0,055')).toBe(0.055);
    expect(parseNonNegativeDecimal('-5')).toBe(0);
    expect(parseNonNegativeDecimal('')).toBe(0);
  });

  it('sanitizes English dot and Vietnamese comma decimal drafts safely on iOS', () => {
    expect(sanitizeDecimalDraft('12.45')).toBe('12.45');
    expect(sanitizeDecimalDraft('12,45')).toBe('12,45');
    expect(sanitizeDecimalDraft('12.4.5')).toBe('12.45');
    expect(sanitizeDecimalDraft('-12,5', true)).toBe('-12,5');
    expect(sanitizeDecimalDraft('-12,5', false)).toBe('12,5');
    expect(sanitizeIntegerDraft('12.5a')).toBe('125');
    expect(normalizeDecimalDraftForCaller('.')).toBe('0');
    expect(normalizeDecimalDraftForCaller(',')).toBe('0');
    expect(normalizeDecimalDraftForCaller('12,5')).toBe('12.5');
    expect(parseDecimalInput('-12,5', true)).toBe(-12.5);
    expect(parseDecimalInput('0.055')).toBe(0.055);
  });
});
