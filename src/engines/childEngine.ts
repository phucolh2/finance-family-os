import type { TimelinePeriod } from '../types/finance';
import type {
  ChildCostOutput,
  ChildLifestyle,
  ChildProfileConfig,
  EarlyFundPlanOutput,
  MaternityShockConfig,
  MultiChildYearlyPoint,
} from '../types/child';
import { monthsBetween } from '../utils/date';
import { safeNumber } from '../utils/math';

export type ChildStageKey =
  | 'infant'
  | 'kindergarten'
  | 'primary'
  | 'highschool'
  | 'university'
  | 'postgrad';

export interface ChildStageBaseCosts {
  food: number;
  education: number;
  englishSkills: number;
  healthcare: number;
  clothesSupplies: number;
  travelExperience: number;
  postGradSupport: number;
}

export type ChildStagePresetMap = Record<ChildStageKey, ChildStageBaseCosts>;

export interface ChildStageMeta {
  key: ChildStageKey;
  label: string;
  ageRangeLabel: string;
}

export const CHILD_STAGE_META: ChildStageMeta[] = [
  { key: 'infant', label: 'Sơ sinh & Nhà trẻ', ageRangeLabel: '0 - 2 tuổi' },
  { key: 'kindergarten', label: 'Mẫu giáo', ageRangeLabel: '3 - 5 tuổi' },
  { key: 'primary', label: 'Tiểu học', ageRangeLabel: '6 - 11 tuổi' },
  { key: 'highschool', label: 'Trung học', ageRangeLabel: '12 - 17 tuổi' },
  { key: 'university', label: 'Đại học', ageRangeLabel: '18 - 21 tuổi' },
  { key: 'postgrad', label: 'Hỗ trợ lập nghiệp', ageRangeLabel: '22 - 24 tuổi' },
];

export const RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE: Record<ChildLifestyle, number> = {
  basic: 20,
  comfortable: 45,
  premium: 75,
  international: 160,
};

const LIFESTYLE_PRESETS: Record<ChildLifestyle, ChildStagePresetMap> = {
  basic: {
    infant: { food: 2.5, education: 0, englishSkills: 0, healthcare: 1.0, clothesSupplies: 1.2, travelExperience: 0.3, postGradSupport: 0 },
    kindergarten: { food: 2.5, education: 1.8, englishSkills: 0.3, healthcare: 0.8, clothesSupplies: 1.0, travelExperience: 0.5, postGradSupport: 0 },
    primary: { food: 3.0, education: 2.0, englishSkills: 0.8, healthcare: 0.8, clothesSupplies: 1.0, travelExperience: 0.7, postGradSupport: 0 },
    highschool: { food: 3.5, education: 3.0, englishSkills: 1.2, healthcare: 0.8, clothesSupplies: 1.2, travelExperience: 1.0, postGradSupport: 0 },
    university: { food: 4.0, education: 4.5, englishSkills: 0, healthcare: 0.8, clothesSupplies: 1.2, travelExperience: 1.0, postGradSupport: 0 },
    postgrad: { food: 0, education: 0, englishSkills: 0, healthcare: 0, clothesSupplies: 0, travelExperience: 0, postGradSupport: 3 },
  },
  comfortable: {
    infant: { food: 4, education: 0, englishSkills: 0, healthcare: 2, clothesSupplies: 3, travelExperience: 1, postGradSupport: 0 },
    kindergarten: { food: 4, education: 5, englishSkills: 1, healthcare: 1.5, clothesSupplies: 2, travelExperience: 1.5, postGradSupport: 0 },
    primary: { food: 5, education: 7, englishSkills: 2.5, healthcare: 1.5, clothesSupplies: 2, travelExperience: 2, postGradSupport: 0 },
    highschool: { food: 6, education: 9, englishSkills: 3.5, healthcare: 1.5, clothesSupplies: 2.5, travelExperience: 2.5, postGradSupport: 0 },
    university: { food: 6, education: 18, englishSkills: 0, healthcare: 1.5, clothesSupplies: 2.5, travelExperience: 2, postGradSupport: 0 },
    postgrad: { food: 0, education: 0, englishSkills: 0, healthcare: 0, clothesSupplies: 0, travelExperience: 0, postGradSupport: 10 },
  },
  premium: {
    infant: { food: 5.5, education: 0, englishSkills: 0, healthcare: 3.0, clothesSupplies: 4.0, travelExperience: 2.0, postGradSupport: 0 },
    kindergarten: { food: 5.5, education: 10.0, englishSkills: 2.5, healthcare: 2.5, clothesSupplies: 3.0, travelExperience: 2.5, postGradSupport: 0 },
    primary: { food: 6.5, education: 14.0, englishSkills: 4.0, healthcare: 2.5, clothesSupplies: 3.0, travelExperience: 3.5, postGradSupport: 0 },
    highschool: { food: 7.5, education: 18.0, englishSkills: 5.5, healthcare: 2.5, clothesSupplies: 3.5, travelExperience: 4.5, postGradSupport: 0 },
    university: { food: 8.0, education: 28.0, englishSkills: 0, healthcare: 2.5, clothesSupplies: 3.5, travelExperience: 4.0, postGradSupport: 0 },
    postgrad: { food: 0, education: 0, englishSkills: 0, healthcare: 0, clothesSupplies: 0, travelExperience: 0, postGradSupport: 15 },
  },
  international: {
    infant: { food: 7.5, education: 0, englishSkills: 0, healthcare: 4.5, clothesSupplies: 5.5, travelExperience: 3.5, postGradSupport: 0 },
    kindergarten: { food: 7.5, education: 20.0, englishSkills: 4.0, healthcare: 3.5, clothesSupplies: 4.5, travelExperience: 4.5, postGradSupport: 0 },
    primary: { food: 9.0, education: 30.0, englishSkills: 6.0, healthcare: 3.5, clothesSupplies: 4.5, travelExperience: 6.0, postGradSupport: 0 },
    highschool: { food: 10.0, education: 42.0, englishSkills: 8.0, healthcare: 3.5, clothesSupplies: 5.0, travelExperience: 8.0, postGradSupport: 0 },
    university: { food: 15.0, education: 65.0, englishSkills: 0, healthcare: 4.0, clothesSupplies: 5.0, travelExperience: 8.0, postGradSupport: 0 },
    postgrad: { food: 0, education: 0, englishSkills: 0, healthcare: 0, clothesSupplies: 0, travelExperience: 0, postGradSupport: 25 },
  },
};

export function getDefaultStageCosts(lifestyle: ChildLifestyle): ChildStagePresetMap {
  const source = LIFESTYLE_PRESETS[lifestyle] || LIFESTYLE_PRESETS.comfortable;
  return {
    infant: { ...source.infant },
    kindergarten: { ...source.kindergarten },
    primary: { ...source.primary },
    highschool: { ...source.highschool },
    university: { ...source.university },
    postgrad: { ...source.postgrad },
  };
}

export interface ChildEngineInput {
  period: TimelinePeriod;
  childBirthMonth?: number;
  childBirthYear?: number;
  lifestyle: ChildLifestyle;
  budgetCapMonthly?: number;
  educationInflationAnnual: number; // in percent, e.g. 6 for 6%
  healthInflationAnnual: number;    // in percent, e.g. 6 for 6%
  generalInflationAnnual: number;   // in percent, e.g. 4 for 4%
  stageOverrides?: Partial<Record<ChildStageKey, Partial<ChildStageBaseCosts>>>;
}

/**
 * Pure child cost calculator.
 * Computes monthly child cost components dynamically based on age, lifestyle preset, and custom stage overrides.
 * Caps the total and applies compounding inflation over time.
 */
export function calculateChildCost(input: ChildEngineInput): ChildCostOutput {
  const inactiveOutput: ChildCostOutput = {
    isActive: false,
    food: 0,
    education: 0,
    englishSkills: 0,
    healthcare: 0,
    clothesSupplies: 0,
    travelExperience: 0,
    universityFund: 0,
    postGradSupport: 0,
    totalMonthly: 0,
    totalYearly: 0,
    notes: ['Con chưa chào đời.'],
  };

  const birthMonth = input.childBirthMonth;
  const birthYear = input.childBirthYear;
  if (!birthMonth || !birthYear) {
    return inactiveOutput;
  }

  const period = input.period;
  const monthsElapsed = monthsBetween(
    { year: birthYear, month: birthMonth },
    { year: period.year, month: period.month }
  );

  if (monthsElapsed < 0) {
    return inactiveOutput;
  }

  const childAge = Math.floor(monthsElapsed / 12);
  const yearsSinceBirth = childAge;

  const preset = LIFESTYLE_PRESETS[input.lifestyle] || LIFESTYLE_PRESETS.comfortable;

  let stageKey: ChildStageKey | null = null;
  let stageNote = '';

  if (childAge <= 2) {
    stageKey = 'infant';
    stageNote = 'Giai đoạn tã sữa sơ sinh.';
  } else if (childAge <= 5) {
    stageKey = 'kindergarten';
    stageNote = 'Giai đoạn mầm non & làm quen ngoại ngữ.';
  } else if (childAge <= 11) {
    stageKey = 'primary';
    stageNote = 'Giai đoạn tiểu học & phát triển kỹ năng.';
  } else if (childAge <= 17) {
    stageKey = 'highschool';
    stageNote = 'Giai đoạn trung học phổ thông.';
  } else if (childAge <= 21) {
    stageKey = 'university';
    stageNote = 'Giai đoạn đại học / du học.';
  } else if (childAge <= 24) {
    stageKey = 'postgrad';
    stageNote = `Hỗ trợ tài chính lập nghiệp năm ${childAge - 21}.`;
  } else {
    return {
      isActive: true,
      childAge,
      food: 0,
      education: 0,
      englishSkills: 0,
      healthcare: 0,
      clothesSupplies: 0,
      travelExperience: 0,
      universityFund: 0,
      postGradSupport: 0,
      totalMonthly: 0,
      totalYearly: 0,
      notes: ['Con đã trưởng thành độc lập tài chính.'],
    };
  }

  const baseStage = preset[stageKey];
  const override = input.stageOverrides?.[stageKey];

  let food = override?.food ?? baseStage.food;
  let education = override?.education ?? baseStage.education;
  let englishSkills = override?.englishSkills ?? baseStage.englishSkills;
  let healthcare = override?.healthcare ?? baseStage.healthcare;
  let clothesSupplies = override?.clothesSupplies ?? baseStage.clothesSupplies;
  let travelExperience = override?.travelExperience ?? baseStage.travelExperience;
  const universityFund = 0;

  let postGradSupport = override?.postGradSupport ?? baseStage.postGradSupport;
  if (stageKey === 'postgrad' && override?.postGradSupport === undefined) {
    // Taper support naturally across ages 22, 23, 24 while preserving comfortable = [10, 7, 5]
    if (childAge === 23) postGradSupport = Math.round(baseStage.postGradSupport * 0.7 * 10) / 10;
    else if (childAge === 24) postGradSupport = Math.round(baseStage.postGradSupport * 0.5 * 10) / 10;
  }

  const notes: string[] = [`Con ${childAge} tuổi.`, stageNote];

  // 2. Apply compounding inflation rates
  const eduInf = safeNumber(input.educationInflationAnnual, 0) / 100;
  const hlthInf = safeNumber(input.healthInflationAnnual, 0) / 100;
  const genInf = safeNumber(input.generalInflationAnnual, 0) / 100;

  education = education * Math.pow(1 + eduInf, yearsSinceBirth);
  englishSkills = englishSkills * Math.pow(1 + eduInf, yearsSinceBirth);
  healthcare = healthcare * Math.pow(1 + hlthInf, yearsSinceBirth);

  food = food * Math.pow(1 + genInf, yearsSinceBirth);
  clothesSupplies = clothesSupplies * Math.pow(1 + genInf, yearsSinceBirth);
  travelExperience = travelExperience * Math.pow(1 + genInf, yearsSinceBirth);
  postGradSupport = postGradSupport * Math.pow(1 + genInf, yearsSinceBirth);

  // 3. Sum raw monthly costs and apply lifestyle cap
  const rawTotalMonthly =
    food +
    education +
    englishSkills +
    healthcare +
    clothesSupplies +
    travelExperience +
    universityFund +
    postGradSupport;

  const cap = safeNumber(input.budgetCapMonthly, RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[input.lifestyle] ?? 35);
  let totalMonthly = rawTotalMonthly;

  if (cap > 0 && rawTotalMonthly > cap) {
    totalMonthly = cap;
    notes.push(`Đã giới hạn chi phí theo ngân sách tối đa (${cap} triệu/tháng).`);
  }

  return {
    isActive: true,
    childAge,
    food,
    education,
    englishSkills,
    healthcare,
    clothesSupplies,
    travelExperience,
    universityFund,
    postGradSupport,
    totalMonthly,
    totalYearly: totalMonthly * 12,
    notes,
  };
}

export interface MultiChildTimelineInput {
  children: ChildProfileConfig[];
  lifestyle: ChildLifestyle;
  budgetCapMonthly: number;
  secondChildDiscountPercent: number;
  maternityShock: MaternityShockConfig;
  educationInflationAnnual: number;
  healthInflationAnnual: number;
  generalInflationAnnual: number;
  planningStartYear: number;
  husbandAgeAtStart: number;
  wifeAgeAtStart: number;
  stageOverrides?: Partial<Record<ChildStageKey, Partial<ChildStageBaseCosts>>>;
  maxAge?: number;
}

/**
 * Pure multi-child calendar simulation.
 * Aggregates recurring monthly costs across multiple children (with sibling discount for child #2+),
 * plus optional one-time net maternity & newborn setup shock in each birth year.
 * Strictly read-only — never mutates other financial modules.
 */
export function simulateMultiChildTimeline(
  input: MultiChildTimelineInput
): MultiChildYearlyPoint[] {
  const validChildren = (input.children || [])
    .filter((c) => Number.isFinite(c.birthYear) && Number.isFinite(c.birthMonth))
    .slice(0, 12)
    .map((c) => ({
      ...c,
      birthYear: Math.max(1990, Math.min(2100, Math.round(c.birthYear))),
      birthMonth: Math.max(1, Math.min(12, Math.round(c.birthMonth))),
    }));
  if (validChildren.length === 0) return [];

  const maxAge = Math.max(18, Math.min(35, safeNumber(input.maxAge, 22)));
  const sortedChildren = [...validChildren].sort(
    (a, b) => a.birthYear * 12 + a.birthMonth - (b.birthYear * 12 + b.birthMonth)
  );

  const minBirthYear = Math.min(...sortedChildren.map((c) => c.birthYear));
  const rawMaxEndYear = Math.max(...sortedChildren.map((c) => c.birthYear + maxAge));
  const maxEndYear = Math.min(rawMaxEndYear, minBirthYear + 80);
  const siblingFactor = Math.max(0.3, Math.min(1, 1 - safeNumber(input.secondChildDiscountPercent, 0) / 100));

  const shock = input.maternityShock;
  const points: MultiChildYearlyPoint[] = [];

  for (let yr = minBirthYear; yr <= maxEndYear; yr++) {
    let activeChildrenCount = 0;
    const ageParts: string[] = [];
    let recurringMonthly = 0;
    let recurringYearly = 0;
    let foodYearly = 0;
    let educationYearly = 0;
    let healthAndSuppliesYearly = 0;
    let experienceAndPostGradYearly = 0;
    const monthlyTotals = Array<number>(12).fill(0);

    // Count births in calendar year `yr` (benefits apply per child; newborn setup shares sibling discount on multiple births)
    const birthsThisYear = sortedChildren.filter((c) => c.birthYear === yr).length;
    const perBirthBenefit = shock.enabled
      ? Math.max(0, safeNumber(shock.insuranceAndSocialBenefit, 0))
      : 0;
    const maternityNetShock =
      shock.enabled && birthsThisYear > 0
        ? Math.max(
            0,
            Math.max(0, safeNumber(shock.prenatalAndDeliveryCost, 0)) * birthsThisYear +
              Math.max(0, safeNumber(shock.newbornSetupCost, 0)) * (birthsThisYear > 1 ? 1 + (birthsThisYear - 1) * siblingFactor : 1) -
              perBirthBenefit * birthsThisYear
          )
        : 0;

    sortedChildren.forEach((child, idx) => {
      const weight = idx === 0 ? 1 : siblingFactor;
      let childActiveMonths = 0;
      let childYearlyTotal = 0;
      let childLatestAge: number | undefined;

      for (let mo = 1; mo <= 12; mo++) {
        const mockPeriod: TimelinePeriod = {
          index: (yr - input.planningStartYear) * 12 + (mo - 1),
          key: `${yr}-${String(mo).padStart(2, '0')}`,
          month: mo,
          year: yr,
          husbandAge: input.husbandAgeAtStart + (yr - input.planningStartYear),
          wifeAge: input.wifeAgeAtStart + (yr - input.planningStartYear),
        };

        const monthlyRes = calculateChildCost({
          period: mockPeriod,
          childBirthMonth: child.birthMonth,
          childBirthYear: child.birthYear,
          lifestyle: input.lifestyle,
          budgetCapMonthly: input.budgetCapMonthly,
          educationInflationAnnual: input.educationInflationAnnual,
          healthInflationAnnual: input.healthInflationAnnual,
          generalInflationAnnual: input.generalInflationAnnual,
          stageOverrides: input.stageOverrides,
        });

        if (monthlyRes.isActive && (monthlyRes.childAge ?? 0) <= maxAge) {
          childActiveMonths += 1;
          childLatestAge = monthlyRes.childAge;
          const mWeightedTotal = monthlyRes.totalMonthly * weight;
          childYearlyTotal += mWeightedTotal;
          monthlyTotals[mo - 1] += mWeightedTotal;

          // Proportional scaling if capped by budgetCapMonthly so components add cleanly to yearly recurring total
          const rawSum =
            monthlyRes.food +
            monthlyRes.education +
            monthlyRes.englishSkills +
            monthlyRes.healthcare +
            monthlyRes.clothesSupplies +
            monthlyRes.travelExperience +
            monthlyRes.postGradSupport;
          const scale = rawSum > 0 ? mWeightedTotal / rawSum : 0;

          foodYearly += monthlyRes.food * scale;
          educationYearly += (monthlyRes.education + monthlyRes.englishSkills) * scale;
          healthAndSuppliesYearly += (monthlyRes.healthcare + monthlyRes.clothesSupplies) * scale;
          experienceAndPostGradYearly += (monthlyRes.travelExperience + monthlyRes.postGradSupport) * scale;
        }
      }

      if (childActiveMonths > 0) {
        activeChildrenCount += 1;
        ageParts.push(`${child.name}: ${childLatestAge ?? 0}t`);
        recurringYearly += childYearlyTotal;
        recurringMonthly += childYearlyTotal / 12;
      }
    });

    const peakMonthlyInYear = Math.max(0, ...monthlyTotals);

    points.push({
      year: yr,
      activeChildrenCount,
      childrenAgesSummary: ageParts.join(' · ') || 'Chưa sinh',
      maternityNetShock,
      recurringMonthly,
      peakMonthlyInYear,
      recurringYearly,
      totalYearlyWithShock: recurringYearly + maternityNetShock,
      foodYearly,
      educationYearly,
      healthAndSuppliesYearly,
      experienceAndPostGradYearly,
    });
  }

  return points;
}

/**
 * Pure sinking-fund style target calculator (PMT with compounding monthly return).
 * Helps estimate required monthly savings to hit University or Maternity targets smoothly.
 */
export function calculateEarlyFundPlan(
  targetAmountMillion: number,
  yearsUntilTarget: number,
  annualReturnPercent: number
): EarlyFundPlanOutput {
  const target = Math.max(0, safeNumber(targetAmountMillion, 0));
  const years = Math.max(0, safeNumber(yearsUntilTarget, 0));
  const months = Math.max(1, Math.round(years * 12));
  const rMonthly = Math.max(0, safeNumber(annualReturnPercent, 0)) / 100 / 12;

  if (target <= 0) {
    return {
      targetAmount: 0,
      yearsUntilTarget: years,
      monthsUntilTarget: months,
      monthlyRequired: 0,
      totalPrincipalContributed: 0,
      projectedInterestEarned: 0,
    };
  }

  const monthlyRequired =
    rMonthly > 0
      ? (target * rMonthly) / (Math.pow(1 + rMonthly, months) - 1)
      : target / months;

  const totalPrincipal = monthlyRequired * months;
  const projectedInterest = Math.max(0, target - totalPrincipal);

  return {
    targetAmount: target,
    yearsUntilTarget: years,
    monthsUntilTarget: months,
    monthlyRequired,
    totalPrincipalContributed: totalPrincipal,
    projectedInterestEarned: projectedInterest,
  };
}
