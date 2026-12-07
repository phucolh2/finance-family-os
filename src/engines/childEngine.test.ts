import { describe, it, expect } from 'vitest';
import { calculateChildCost, simulateMultiChildTimeline, calculateEarlyFundPlan } from './childEngine';
import type { ChildEngineInput } from './childEngine';

describe('childEngine', () => {
  const baseInput: ChildEngineInput = {
    period: { year: 2030, month: 1, index: 0, key: '2030-01', husbandAge: 30, wifeAge: 28 },
    childBirthMonth: 1,
    childBirthYear: 2026,
    lifestyle: 'comfortable',
    budgetCapMonthly: 35,
    educationInflationAnnual: 6,
    healthInflationAnnual: 6,
    generalInflationAnnual: 4,
  };

  it('should return inactive if birth date is missing', () => {
    const result = calculateChildCost({
      ...baseInput,
      childBirthMonth: undefined,
      childBirthYear: undefined
    });
    expect(result.isActive).toBe(false);
  });

  it('should return inactive if period is before birth', () => {
    const result = calculateChildCost({
      ...baseInput,
      period: { year: 2025, month: 1, index: 0, key: '2025-01', husbandAge: 30, wifeAge: 28 }
    });
    expect(result.isActive).toBe(false);
  });

  it('should return 0 cost if child is >= 25', () => {
    const result = calculateChildCost({
      ...baseInput,
      period: { year: 2055, month: 1, index: 0, key: '2055-01', husbandAge: 30, wifeAge: 28 } // age 29
    });
    expect(result.isActive).toBe(true);
    expect(result.totalMonthly).toBe(0);
    expect(result.notes.some(n => n.includes('trưởng thành'))).toBe(true);
  });

  it('should calculate infant cost without inflation', () => {
    const result = calculateChildCost({
      ...baseInput,
      period: { year: 2026, month: 6, index: 0, key: '2026-06', husbandAge: 30, wifeAge: 28 } // 5 months old -> age 0
    });
    expect(result.childAge).toBe(0);
    // Base cost: food(4) + health(2) + clothes(3) + travel(1) = 10
    expect(result.food).toBe(4);
    expect(result.healthcare).toBe(2);
    expect(result.clothesSupplies).toBe(3);
    expect(result.travelExperience).toBe(1);
    expect(result.totalMonthly).toBe(10);
  });

  it('should apply compounding inflation for older child', () => {
    const result = calculateChildCost({
      ...baseInput,
      period: { year: 2036, month: 1, index: 0, key: '2036-01', husbandAge: 30, wifeAge: 28 } // age 10 -> primary school
    });
    expect(result.childAge).toBe(10);
    
    // primary: food(5), health(1.5), clothes(2), travel(2), edu(7), eng(2.5)
    // gen(4%), health(6%), edu(6%)
    
    const food = 5 * Math.pow(1.04, 10);
    const edu = 7 * Math.pow(1.06, 10);
    
    expect(result.food).toBeCloseTo(food, 5);
    expect(result.education).toBeCloseTo(edu, 5);
  });

  it('should apply budget cap', () => {
    const result = calculateChildCost({
      ...baseInput,
      period: { year: 2046, month: 1, index: 0, key: '2046-01', husbandAge: 30, wifeAge: 28 }, // age 20 -> university
      budgetCapMonthly: 15 // Very low cap
    });
    
    expect(result.childAge).toBe(20);
    expect(result.totalMonthly).toBe(15);
    expect(result.notes.some(n => n.includes('Đã giới hạn'))).toBe(true);
  });

  it('should calculate age groups correctly', () => {
    const testAge = (age: number) => calculateChildCost({
      ...baseInput,
      period: { year: 2026 + age, month: 1, index: 0, key: 'test', husbandAge: 30, wifeAge: 28 },
      educationInflationAnnual: 0, healthInflationAnnual: 0, generalInflationAnnual: 0
    });

    // <= 2
    expect(testAge(2).food).toBe(4);
    // <= 5
    expect(testAge(5).education).toBe(5);
    // <= 11
    expect(testAge(11).education).toBe(7);
    // <= 17
    expect(testAge(17).education).toBe(9);
    // <= 21
    expect(testAge(21).education).toBe(18);
    // 22
    expect(testAge(22).postGradSupport).toBe(10);
    // 23
    expect(testAge(23).postGradSupport).toBe(7);
    // 24
    expect(testAge(24).postGradSupport).toBe(5);
  });

  it('produces clearly differentiated costs across basic, comfortable, premium, and international lifestyles', () => {
    const runWithLifestyle = (lifestyle: ChildEngineInput['lifestyle']) =>
      calculateChildCost({
        ...baseInput,
        lifestyle,
        budgetCapMonthly: 300,
        period: { year: 2036, month: 1, index: 0, key: '2036-01', husbandAge: 30, wifeAge: 28 },
        educationInflationAnnual: 0,
        healthInflationAnnual: 0,
        generalInflationAnnual: 0,
      });

    const basic = runWithLifestyle('basic').totalMonthly;
    const comfortable = runWithLifestyle('comfortable').totalMonthly;
    const premium = runWithLifestyle('premium').totalMonthly;
    const international = runWithLifestyle('international').totalMonthly;

    expect(basic).toBeLessThan(comfortable);
    expect(comfortable).toBeLessThan(premium);
    expect(premium).toBeLessThan(international);
  });

  it('applies custom stageOverrides on top of selected lifestyle', () => {
    const result = calculateChildCost({
      ...baseInput,
      lifestyle: 'basic',
      budgetCapMonthly: 100,
      period: { year: 2036, month: 1, index: 0, key: '2036-01', husbandAge: 30, wifeAge: 28 },
      educationInflationAnnual: 0,
      healthInflationAnnual: 0,
      generalInflationAnnual: 0,
      stageOverrides: {
        primary: { education: 12.5, englishSkills: 4.5 },
      },
    });

    expect(result.education).toBe(12.5);
    expect(result.englishSkills).toBe(4.5);
    expect(result.food).toBe(3); // preserved from basic preset
  });

  it('simulateMultiChildTimeline aggregates twins/multiple children with sibling discount and net maternity shock', () => {
    const timeline = simulateMultiChildTimeline({
      children: [
        { id: 'c1', name: 'Bé 1', birthMonth: 1, birthYear: 2027 },
        { id: 'c2', name: 'Bé 2', birthMonth: 1, birthYear: 2027 },
      ],
      lifestyle: 'comfortable',
      budgetCapMonthly: 100,
      secondChildDiscountPercent: 20,
      maternityShock: {
        enabled: true,
        prenatalAndDeliveryCost: 45,
        newbornSetupCost: 25,
        insuranceAndSocialBenefit: 30,
      },
      educationInflationAnnual: 0,
      healthInflationAnnual: 0,
      generalInflationAnnual: 0,
      planningStartYear: 2026,
      husbandAgeAtStart: 30,
      wifeAgeAtStart: 28,
      maxAge: 22,
    });

    expect(timeline.length).toBe(23);
    const birthYearRow = timeline.find((r) => r.year === 2027)!;
    expect(birthYearRow.activeChildrenCount).toBe(2);
    // 1 infant comfortable = 10/month -> 2 infants with 20% sibling discount = 18/month = 216/year
    expect(birthYearRow.peakMonthlyInYear).toBeCloseTo(18, 4);
    expect(birthYearRow.recurringYearly).toBeCloseTo(216, 4);
    // Maternity shock for 2 babies: 45*2 + 25*(1+0.8) - 30*2 = 90 + 45 - 60 = 75
    expect(birthYearRow.maternityNetShock).toBeCloseTo(75, 4);
    expect(birthYearRow.totalYearlyWithShock).toBeCloseTo(291, 4);
  });

  it('calculateEarlyFundPlan computes exact compounding monthly contribution to reach target', () => {
    const plan = calculateEarlyFundPlan(1000, 10, 6);
    // FV of 6.10205/month over 120 months at 0.5%/mo == 1000
    expect(plan.monthsUntilTarget).toBe(120);
    expect(plan.monthlyRequired).toBeCloseTo(6.102, 2);
    expect(plan.totalPrincipalContributed + plan.projectedInterestEarned).toBeCloseTo(1000, 3);
  });
});
