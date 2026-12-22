import { describe, it, expect } from 'vitest';
import { evaluateCalcExpression } from './quickCalc';

describe('quickCalc arithmetic & currency shorthand engine', () => {
  it('evaluates standard 3-decimal million math accurately', () => {
    const res = evaluateCalcExpression('0.55 + 0.125 + 12.465', 'million');
    expect(res.ok).toBe(true);
    expect(res.millionValue).toBe(13.14);
    expect(res.numericCopyText).toBe('13.14');
    expect(res.vndValue).toBe(13_140_000);
  });

  it('supports Vietnamese shorthands k, tr, ty and splitting by 2 inside expressions', () => {
    const res = evaluateCalcExpression('(450k + 320k) / 2', 'million');
    expect(res.ok).toBe(true);
    expect(res.millionValue).toBe(0.385);
    expect(res.numericCopyText).toBe('0.385');

    const mixed = evaluateCalcExpression('1.2tr + 350k', 'million');
    expect(mixed.ok).toBe(true);
    expect(mixed.millionValue).toBe(1.55);

    const billion = evaluateCalcExpression('1.5ty - 200tr', 'million');
    expect(billion.ok).toBe(true);
    expect(billion.millionValue).toBe(1300);
  });

  it('supports bare thousand and VND input scales with dimensionless scalars', () => {
    const thousandMode = evaluateCalcExpression('(450 + 320) / 2', 'thousand');
    expect(thousandMode.ok).toBe(true);
    expect(thousandMode.millionValue).toBe(0.385);

    const coffee = evaluateCalcExpression('10 * 45', 'thousand');
    expect(coffee.ok).toBe(true);
    expect(coffee.millionValue).toBe(0.45);

    const vndMode = evaluateCalcExpression('450000 + 320000', 'vnd');
    expect(vndMode.ok).toBe(true);
    expect(vndMode.millionValue).toBe(0.77);
  });

  it('handles percentage adjustments and rejects divide-by-zero cleanly', () => {
    const pct = evaluateCalcExpression('100 + 10%', 'million');
    expect(pct.ok).toBe(true);
    expect(pct.millionValue).toBe(110);

    const divZero = evaluateCalcExpression('10 / 0', 'million');
    expect(divZero.ok).toBe(false);
    expect(divZero.error).toContain('0');
  });

  it('guards against excessively long expressions and deep parenthesis nesting without crashing', () => {
    const deepNested = '('.repeat(40) + '1 + 2' + ')'.repeat(40);
    const deepRes = evaluateCalcExpression(deepNested, 'million');
    expect(deepRes.ok).toBe(false);

    const hugeExpr = '1+'.repeat(250) + '1';
    const hugeRes = evaluateCalcExpression(hugeExpr, 'million');
    expect(hugeRes.ok).toBe(false);
  });

  it('supports Vietnamese decimal commas and VND thousands commas consistently', () => {
    const vnDec = evaluateCalcExpression('0,5 + 1,25', 'million');
    expect(vnDec.ok).toBe(true);
    expect(vnDec.millionValue).toBe(1.75);

    const vnMixed = evaluateCalcExpression('0,055tr + 350k', 'million');
    expect(vnMixed.ok).toBe(true);
    expect(vnMixed.millionValue).toBe(0.405);

    const vndThousands = evaluateCalcExpression('450,000 + 320,000', 'vnd');
    expect(vndThousands.ok).toBe(true);
    expect(vndThousands.millionValue).toBe(0.77);
  });
});
