import React, { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { PageHeader } from '../components/ui/PageHeader';
import { WarningBox } from '../components/ui/WarningBox';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { Button } from '../components/ui/Button';
import {
  calculateChildCost,
  calculateEarlyFundPlan,
  CHILD_STAGE_META,
  getDefaultStageCosts,
  RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE,
  simulateMultiChildTimeline,
  type ChildStageBaseCosts,
  type ChildStageKey,
} from '../engines/childEngine';
import { runProjection } from '../engines/projectionEngine';
import {
  formatTableMoneyVNDMillion,
  formatKpiMoneyVNDMillion,
  formatAxisMoneyVNDMillion,
  formatTooltipMoneyVNDMillion,
} from '../utils/format';
import { parseNonNegativeDecimal, roundMillion } from '../utils/budgetAmount';
import { useShareModal } from '../context/ShareContext';
import {
  AreaChart,
  Area,
  Bar,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts';
import {
  Baby,
  GraduationCap,
  Coins,
  Settings2,
  RotateCcw,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Users,
  Plus,
  Trash2,
  HeartPulse,
  ShieldCheck,
  PiggyBank,
  GitCompare,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { TimelinePeriod } from '../types/finance';
import type { ChildLifestyle, ChildProfileConfig, MaternityShockConfig } from '../types/child';

const LIFESTYLE_OPTIONS: {
  value: ChildLifestyle;
  label: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    value: 'basic',
    label: 'Cơ bản',
    description: 'Trường công lập, chi tiêu tối giản',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  {
    value: 'comfortable',
    label: 'Thoải mái',
    description: 'Bán công / tư vừa, ngoại ngữ cân bằng',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'premium',
    label: 'Cao cấp',
    description: 'Tư thục song ngữ, kỹ năng chuyên sâu',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    value: 'international',
    label: 'Quốc tế',
    description: 'Trường quốc tế, định hướng du học',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
];

const COST_FIELDS: { key: keyof ChildStageBaseCosts; label: string }[] = [
  { key: 'food', label: 'Ăn uống' },
  { key: 'education', label: 'Học phí' },
  { key: 'englishSkills', label: 'Ngoại ngữ' },
  { key: 'healthcare', label: 'Y tế' },
  { key: 'clothesSupplies', label: 'Đồ dùng' },
  { key: 'travelExperience', label: 'Trải nghiệm' },
  { key: 'postGradSupport', label: 'Lập nghiệp' },
];

const DEFAULT_MATERNITY_SHOCK: MaternityShockConfig = {
  enabled: true,
  prenatalAndDeliveryCost: 45,
  newbornSetupCost: 25,
  insuranceAndSocialBenefit: 30,
};

function resolveInitialChildren(config: Record<string, any>): ChildProfileConfig[] {
  if (Array.isArray(config.children) && config.children.length > 0) {
    return config.children.map((c: any, idx: number) => ({
      id: typeof c.id === 'string' && c.id ? c.id : `child_${idx + 1}`,
      name: typeof c.name === 'string' && c.name.trim() ? c.name : `Bé ${idx + 1}`,
      birthMonth: Number(c.birthMonth) || 10,
      birthYear: Number(c.birthYear) || 2027,
    }));
  }
  return [
    {
      id: 'child_1',
      name: 'Bé 1',
      birthMonth: Number(config.birthMonth) || 10,
      birthYear: Number(config.birthYear) || 2031,
    },
  ];
}

export const ChildCostEstimator: React.FC = () => {
  const { state, updateToolConfig, selectedPeriodKey } = useAppContext();
  const { openShareModal } = useShareModal();
  const config = (state.toolConfigs?.childCostEstimator || {}) as Record<string, any>;

  const [children, setChildren] = useState<ChildProfileConfig[]>(() => resolveInitialChildren(config));
  const initialLifestyle: ChildLifestyle = (config.lifestyle as ChildLifestyle) ?? 'premium';
  const [lifestyle, setLifestyle] = useState<ChildLifestyle>(initialLifestyle);
  const [compareLifestyle, setCompareLifestyle] = useState<ChildLifestyle>(
    (config.compareLifestyle as ChildLifestyle) ??
      (initialLifestyle === 'comfortable' ? 'premium' : 'comfortable')
  );
  const [budgetCapMonthly, setBudgetCapMonthly] = useState<number>(
    config.budgetCapMonthly ?? RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[initialLifestyle] ?? 75
  );
  const [secondChildDiscountPercent, setSecondChildDiscountPercent] = useState<number>(
    config.secondChildDiscountPercent ?? 15
  );
  const [maternityShock, setMaternityShock] = useState<MaternityShockConfig>(() => ({
    enabled: config.maternityShock?.enabled ?? DEFAULT_MATERNITY_SHOCK.enabled,
    prenatalAndDeliveryCost:
      config.maternityShock?.prenatalAndDeliveryCost ?? DEFAULT_MATERNITY_SHOCK.prenatalAndDeliveryCost,
    newbornSetupCost:
      config.maternityShock?.newbornSetupCost ?? DEFAULT_MATERNITY_SHOCK.newbornSetupCost,
    insuranceAndSocialBenefit:
      config.maternityShock?.insuranceAndSocialBenefit ?? DEFAULT_MATERNITY_SHOCK.insuranceAndSocialBenefit,
  }));
  const [stageOverrides, setStageOverrides] = useState<
    Partial<Record<ChildStageKey, Partial<ChildStageBaseCosts>>>
  >(config.stageOverrides ?? {});
  const [previewReturnAnnual, setPreviewReturnAnnual] = useState<number>(
    config.previewReturnAnnual ?? state.assumptions?.savingsInterestRateAnnual ?? 5.5
  );
  const [isEditingStages, setIsEditingStages] = useState<boolean>(
    Boolean(config.isEditingStages ?? false)
  );
  const [chartView, setChartView] = useState<'multi_year' | 'single_age'>(
    config.chartView === 'single_age' ? 'single_age' : 'multi_year'
  );
  const [tableView, setTableView] = useState<'multi_year' | 'single_age'>(
    config.tableView === 'single_age' ? 'single_age' : 'multi_year'
  );

  const primaryChild = children[0] || { id: 'child_1', name: 'Bé 1', birthMonth: 10, birthYear: 2031 };
  const birthMonth = primaryChild.birthMonth;
  const birthYear = primaryChild.birthYear;

  const isFirstMountRef = React.useRef(true);
  const isDirtyRef = React.useRef(false);
  const latestPayloadRef = React.useRef<Record<string, unknown>>({});
  const updateToolConfigRef = React.useRef(updateToolConfig);
  updateToolConfigRef.current = updateToolConfig;

  latestPayloadRef.current = {
    birthMonth: primaryChild.birthMonth,
    birthYear: primaryChild.birthYear,
    children,
    lifestyle,
    compareLifestyle,
    budgetCapMonthly,
    secondChildDiscountPercent,
    maternityShock,
    stageOverrides,
    previewReturnAnnual,
    isEditingStages,
    chartView,
    tableView,
  };

  // Persist strictly inside state.toolConfigs.childCostEstimator — flush pending change ONLY on real unmount
  React.useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return undefined;
    }
    isDirtyRef.current = true;
    const handler = setTimeout(() => {
      isDirtyRef.current = false;
      updateToolConfigRef.current('childCostEstimator', latestPayloadRef.current);
    }, 400);
    return () => {
      clearTimeout(handler);
    };
  }, [
    primaryChild.birthMonth,
    primaryChild.birthYear,
    children,
    lifestyle,
    compareLifestyle,
    budgetCapMonthly,
    secondChildDiscountPercent,
    maternityShock,
    stageOverrides,
    previewReturnAnnual,
    isEditingStages,
    chartView,
    tableView,
  ]);

  React.useEffect(() => {
    return () => {
      if (isDirtyRef.current) {
        isDirtyRef.current = false;
        updateToolConfigRef.current('childCostEstimator', latestPayloadRef.current);
      }
    };
  }, []);

  const handleSelectLifestyle = (nextLifestyle: ChildLifestyle) => {
    setLifestyle(nextLifestyle);
    setBudgetCapMonthly(RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[nextLifestyle]);
  };

  const defaultStageCosts = useMemo(() => getDefaultStageCosts(lifestyle), [lifestyle]);

  const handleStageCostChange = (
    stageKey: ChildStageKey,
    field: keyof ChildStageBaseCosts,
    rawVal: string
  ) => {
    const parsed = rawVal.trim() === '' ? 0 : parseNonNegativeDecimal(rawVal);
    if (Number.isNaN(parsed)) return;

    setStageOverrides((prev) => ({
      ...prev,
      [stageKey]: {
        ...(prev[stageKey] || {}),
        [field]: parsed,
      },
    }));
  };

  const handleAddChild = () => {
    const lastChild = children[children.length - 1] || primaryChild;
    const nextIdx = children.length + 1;
    setChildren((prev) => [
      ...prev,
      {
        id: `child_${Date.now()}_${nextIdx}`,
        name: `Bé ${nextIdx}`,
        birthMonth: lastChild.birthMonth,
        birthYear: Math.min(2045, lastChild.birthYear + 2),
      },
    ]);
  };

  const handleEnableTwinsPreset = () => {
    if (children.length === 1) {
      setChildren((prev) => [
        prev[0],
        {
          id: `child_twin_${Date.now()}`,
          name: `${prev[0].name} (Song sinh 2)`,
          birthMonth: prev[0].birthMonth,
          birthYear: prev[0].birthYear,
        },
      ]);
      return;
    }
    // Sync child 2 to match child 1's birth date as twins
    setChildren((prev) =>
      prev.map((c, idx) =>
        idx === 1 ? { ...c, birthMonth: prev[0].birthMonth, birthYear: prev[0].birthYear } : c
      )
    );
  };

  const handleUpdateChild = (id: string, patch: Partial<ChildProfileConfig>) => {
    setChildren((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleRemoveChild = (id: string) => {
    if (children.length <= 1) return;
    setChildren((prev) => prev.filter((c) => c.id !== id));
  };

  const growthNames: string[] = useMemo(() => {
    const raw = state.toolConfigs?.childGrowth?.children;
    return Array.isArray(raw) ? raw.filter((n: unknown) => typeof n === 'string' && n.trim().length > 0) : [];
  }, [state.toolConfigs?.childGrowth?.children]);

  const handleSyncNamesFromChildGrowth = () => {
    if (growthNames.length === 0) return;
    setChildren((prev) => {
      const updated = prev.map((c, idx) =>
        growthNames[idx] ? { ...c, name: growthNames[idx] } : c
      );
      if (growthNames.length > prev.length) {
        for (let i = prev.length; i < growthNames.length; i++) {
          updated.push({
            id: `child_sync_${i + 1}`,
            name: growthNames[i],
            birthMonth: prev[0]?.birthMonth ?? 10,
            birthYear: prev[0]?.birthYear ?? 2027,
          });
        }
      }
      return updated;
    });
  };

  const hasCustomOverrides = Object.keys(stageOverrides).length > 0;
  const eduInflation = state.assumptions?.educationInflationRateAnnual ?? 6;
  const medInflation = state.assumptions?.medicalInflationRateAnnual ?? 6;
  const genInflation = state.assumptions?.generalInflationRateAnnual ?? 4;
  const planningStartYear = state.profile?.planningStartYear ?? 2026;
  const husbandAgeAtStart = state.profile?.husbandAgeAtStart ?? 30;
  const wifeAgeAtStart = state.profile?.wifeAgeAtStart ?? 28;

  // Read-only projection to check real family income & surplus capacity (zero state modification)
  const projection = useMemo(() => {
    return runProjection({
      profile: state.profile,
      incomeSchedule: state.incomeSchedule || [],
      budgetSchedule: state.budgetSchedule || [],
      expenseSchedule: state.expenseSchedule || [],
      lifeEvents: state.lifeEvents || [],
      assets: state.assets || [],
      assumptions: state.assumptions,
      investmentDeals: state.investmentDeals || [],
      savingsDeposits: state.savingsDeposits || [],
      sinkingFunds: state.sinkingFunds || [],
      debts: state.debts || [],
      projectionAdjustments: state.projectionAdjustments,
      lifeStages: state.lifeStages,
      fundTransfers: state.fundTransfers,
    });
  }, [
    state.profile,
    state.incomeSchedule,
    state.budgetSchedule,
    state.expenseSchedule,
    state.lifeEvents,
    state.assets,
    state.assumptions,
    state.investmentDeals,
    state.savingsDeposits,
    state.sinkingFunds,
    state.debts,
    state.projectionAdjustments,
    state.lifeStages,
    state.fundTransfers,
  ]);

  const projectionByYear = useMemo(() => {
    const map = new Map<number, { incomeYearly: number; surplusYearly: number; avgMonthlyIncome: number; avgMonthlySurplus: number }>();
    projection.yearlyRows.forEach((row) => {
      const surplusYearly = Math.max(
        0,
        (row.averageInvestmentMonthly + row.averageSavingMonthly) * 12
      );
      map.set(row.year, {
        incomeYearly: row.totalIncomeYearly,
        surplusYearly,
        avgMonthlyIncome: row.totalIncomeYearly / 12,
        avgMonthlySurplus: surplusYearly / 12,
      });
    });
    return map;
  }, [projection.yearlyRows]);

  const multiChildTimeline = useMemo(
    () =>
      simulateMultiChildTimeline({
        children,
        lifestyle,
        budgetCapMonthly,
        secondChildDiscountPercent,
        maternityShock,
        educationInflationAnnual: eduInflation,
        healthInflationAnnual: medInflation,
        generalInflationAnnual: genInflation,
        planningStartYear,
        husbandAgeAtStart,
        wifeAgeAtStart,
        stageOverrides,
        maxAge: 22,
      }),
    [
      children,
      lifestyle,
      budgetCapMonthly,
      secondChildDiscountPercent,
      maternityShock,
      eduInflation,
      medInflation,
      genInflation,
      planningStartYear,
      husbandAgeAtStart,
      wifeAgeAtStart,
      stageOverrides,
    ]
  );

  // Comparison timeline for selected compareLifestyle
  const compareMultiChildTimeline = useMemo(
    () =>
      simulateMultiChildTimeline({
        children,
        lifestyle: compareLifestyle,
        budgetCapMonthly: RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[compareLifestyle],
        secondChildDiscountPercent,
        maternityShock,
        educationInflationAnnual: eduInflation,
        healthInflationAnnual: medInflation,
        generalInflationAnnual: genInflation,
        planningStartYear,
        husbandAgeAtStart,
        wifeAgeAtStart,
        maxAge: 22,
      }),
    [
      children,
      compareLifestyle,
      secondChildDiscountPercent,
      maternityShock,
      eduInflation,
      medInflation,
      genInflation,
      planningStartYear,
      husbandAgeAtStart,
      wifeAgeAtStart,
    ]
  );

  // Total 0-22 cost across all 4 lifestyle cards (for 1 child and full multi-child set)
  const lifestyleComparison = useMemo(() => {
    const result: Record<ChildLifestyle, { single: number; multiTotal: number }> = {
      basic: { single: 0, multiTotal: 0 },
      comfortable: { single: 0, multiTotal: 0 },
      premium: { single: 0, multiTotal: 0 },
      international: { single: 0, multiTotal: 0 },
    };
    LIFESTYLE_OPTIONS.forEach((opt) => {
      const multiPts = simulateMultiChildTimeline({
        children,
        lifestyle: opt.value,
        budgetCapMonthly: RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[opt.value],
        secondChildDiscountPercent,
        maternityShock,
        educationInflationAnnual: eduInflation,
        healthInflationAnnual: medInflation,
        generalInflationAnnual: genInflation,
        planningStartYear,
        husbandAgeAtStart,
        wifeAgeAtStart,
        maxAge: 22,
      });
      const singlePts = simulateMultiChildTimeline({
        children: [primaryChild],
        lifestyle: opt.value,
        budgetCapMonthly: RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[opt.value],
        secondChildDiscountPercent: 0,
        maternityShock: { ...maternityShock, enabled: false },
        educationInflationAnnual: eduInflation,
        healthInflationAnnual: medInflation,
        generalInflationAnnual: genInflation,
        planningStartYear,
        husbandAgeAtStart,
        wifeAgeAtStart,
        maxAge: 22,
      });
      result[opt.value] = {
        single: Math.round(singlePts.reduce((s, r) => s + r.recurringYearly, 0)),
        multiTotal: Math.round(multiPts.reduce((s, r) => s + r.totalYearlyWithShock, 0)),
      };
    });
    return result;
  }, [
    children,
    primaryChild,
    secondChildDiscountPercent,
    maternityShock,
    eduInflation,
    medInflation,
    genInflation,
    planningStartYear,
    husbandAgeAtStart,
    wifeAgeAtStart,
  ]);

  const childAgeRange = useMemo(() => Array.from({ length: 23 }, (_, i) => i), []);

  // Single-child age breakdown (0-22 years old based on primary child)
  const childCostData = useMemo(() => {
    return childAgeRange.map((age) => {
      const mockPeriod: TimelinePeriod = {
        index: age * 12,
        key: `${birthYear + age}-${String(birthMonth).padStart(2, '0')}`,
        month: birthMonth,
        year: birthYear + age,
        husbandAge: husbandAgeAtStart + (birthYear - planningStartYear) + age,
        wifeAge: wifeAgeAtStart + (birthYear - planningStartYear) + age,
      };

      const cost = calculateChildCost({
        period: mockPeriod,
        childBirthMonth: birthMonth,
        childBirthYear: birthYear,
        lifestyle,
        budgetCapMonthly,
        educationInflationAnnual: eduInflation,
        healthInflationAnnual: medInflation,
        generalInflationAnnual: genInflation,
        stageOverrides,
      });

      const rawSum =
        cost.food +
        cost.education +
        cost.englishSkills +
        cost.healthcare +
        cost.clothesSupplies +
        cost.travelExperience +
        cost.postGradSupport;
      const scale = rawSum > 0 ? cost.totalMonthly / rawSum : 0;

      return {
        age,
        year: birthYear + age,
        'Chi phí tháng': Math.round(cost.totalMonthly * 100) / 100,
        'Chi phí năm': Math.round(cost.totalYearly),
        food: cost.food,
        education: cost.education,
        englishSkills: cost.englishSkills,
        healthcare: cost.healthcare,
        clothesSupplies: cost.clothesSupplies,
        travelExperience: cost.travelExperience,
        postGradSupport: cost.postGradSupport,
        // Capped stacked buckets matching totalMonthly cleanly
        stackedFood: Math.round(cost.food * scale * 100) / 100,
        stackedEdu: Math.round((cost.education + cost.englishSkills) * scale * 100) / 100,
        stackedHealthSupplies: Math.round((cost.healthcare + cost.clothesSupplies) * scale * 100) / 100,
        stackedExpPostGrad: Math.round((cost.travelExperience + cost.postGradSupport) * scale * 100) / 100,
        notes: cost.notes.join(' '),
      };
    });
  }, [
    birthMonth,
    birthYear,
    lifestyle,
    budgetCapMonthly,
    stageOverrides,
    childAgeRange,
    eduInflation,
    medInflation,
    genInflation,
    planningStartYear,
    husbandAgeAtStart,
    wifeAgeAtStart,
  ]);

  const totalAllChildrenWithShock = useMemo(
    () => multiChildTimeline.reduce((sum, r) => sum + r.totalYearlyWithShock, 0),
    [multiChildTimeline]
  );

  const totalMaternityShockAll = useMemo(
    () => multiChildTimeline.reduce((sum, r) => sum + r.maternityNetShock, 0),
    [multiChildTimeline]
  );

  const universityTotalAllChildren = useMemo(() => {
    const siblingFactor = Math.max(0.3, Math.min(1, 1 - secondChildDiscountPercent / 100));
    let total = 0;
    children.forEach((child, idx) => {
      const weight = idx === 0 ? 1 : siblingFactor;
      for (let age = 18; age <= 21; age++) {
        const yr = child.birthYear + age;
        const mockPeriod: TimelinePeriod = {
          index: age * 12,
          key: `${yr}-${String(child.birthMonth).padStart(2, '0')}`,
          month: child.birthMonth,
          year: yr,
          husbandAge: husbandAgeAtStart + (yr - planningStartYear),
          wifeAge: wifeAgeAtStart + (yr - planningStartYear),
        };
        const c = calculateChildCost({
          period: mockPeriod,
          childBirthMonth: child.birthMonth,
          childBirthYear: child.birthYear,
          lifestyle,
          budgetCapMonthly,
          educationInflationAnnual: eduInflation,
          healthInflationAnnual: medInflation,
          generalInflationAnnual: genInflation,
          stageOverrides,
        });
        total += c.totalYearly * weight;
      }
    });
    return total;
  }, [
    children,
    secondChildDiscountPercent,
    lifestyle,
    budgetCapMonthly,
    eduInflation,
    medInflation,
    genInflation,
    stageOverrides,
    husbandAgeAtStart,
    wifeAgeAtStart,
    planningStartYear,
  ]);

  const peakPoint = useMemo(() => {
    if (multiChildTimeline.length === 0) return null;
    return multiChildTimeline.reduce((max, item) =>
      item.peakMonthlyInYear > max.peakMonthlyInYear ? item : max
    );
  }, [multiChildTimeline]);

  // Observation year from selectedPeriodKey (avoid hardcoded new Date() per Impact Analysis)
  const observedYear = useMemo(() => {
    if (selectedPeriodKey) {
      const yr = Number(selectedPeriodKey.split('-')[0]);
      if (Number.isFinite(yr) && yr > 2000) return yr;
    }
    return planningStartYear;
  }, [selectedPeriodKey, planningStartYear]);

  // Affordability assessment across projected years
  const affordabilityMetrics = useMemo(() => {
    const rowsWithProjection = multiChildTimeline
      .map((pt) => {
        const proj = projectionByYear.get(pt.year);
        if (!proj || proj.incomeYearly <= 0) return null;
        const sharePercent = (pt.totalYearlyWithShock / proj.incomeYearly) * 100;
        const surplusGapYearly = proj.surplusYearly - pt.totalYearlyWithShock;
        return {
          year: pt.year,
          sharePercent,
          surplusGapMonthly: surplusGapYearly / 12,
          monthlyCostWithShock: pt.totalYearlyWithShock / 12,
          avgMonthlyIncome: proj.avgMonthlyIncome,
          avgMonthlySurplus: proj.avgMonthlySurplus,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (rowsWithProjection.length === 0) return null;

    const worstYear = rowsWithProjection.reduce((w, r) =>
      r.sharePercent > w.sharePercent ? r : w
    );
    const deficitYearsCount = rowsWithProjection.filter((r) => r.surplusGapMonthly < 0).length;

    return {
      worstYear,
      deficitYearsCount,
      checkedYearsCount: rowsWithProjection.length,
    };
  }, [multiChildTimeline, projectionByYear]);

  // Early university & maternity sinking-fund previews (pure calculation only)
  const earliestBirthYear = Math.min(...children.map((c) => c.birthYear));
  const yearsUntilBirth = Math.max(0.5, earliestBirthYear - observedYear);
  const yearsUntilUni = Math.max(1, earliestBirthYear + 18 - observedYear);

  const maternityEarlyPlan = useMemo(
    () => calculateEarlyFundPlan(totalMaternityShockAll, yearsUntilBirth, previewReturnAnnual),
    [totalMaternityShockAll, yearsUntilBirth, previewReturnAnnual]
  );

  const universityEarlyPlan = useMemo(
    () => calculateEarlyFundPlan(universityTotalAllChildren, yearsUntilUni, previewReturnAnnual),
    [universityTotalAllChildren, yearsUntilUni, previewReturnAnnual]
  );

  // Calendar chart data enriched with projected surplus overlay (read-only)
  const multiYearChartData = useMemo(() => {
    return multiChildTimeline.map((pt) => {
      const proj = projectionByYear.get(pt.year);
      return {
        year: pt.year,
        childrenAgesSummary: pt.childrenAgesSummary,
        'Ăn uống': Math.round(pt.foodYearly * 10) / 10,
        'Học tập & Ngoại ngữ': Math.round(pt.educationYearly * 10) / 10,
        'Y tế & Đồ dùng': Math.round(pt.healthAndSuppliesYearly * 10) / 10,
        'Trải nghiệm & Lập nghiệp': Math.round(pt.experienceAndPostGradYearly * 10) / 10,
        'Thai sản năm sinh': Math.round(pt.maternityNetShock * 10) / 10,
        'Thặng dư ĐT+TK dự kiến': proj ? Math.round(proj.surplusYearly * 10) / 10 : null,
      };
    });
  }, [multiChildTimeline, projectionByYear]);

  // Scenario diff metrics
  const compareTotalCost = useMemo(
    () => compareMultiChildTimeline.reduce((sum, r) => sum + r.totalYearlyWithShock, 0),
    [compareMultiChildTimeline]
  );
  const comparePeakMonthly = useMemo(() => {
    if (compareMultiChildTimeline.length === 0) return 0;
    return Math.max(...compareMultiChildTimeline.map((r) => r.peakMonthlyInYear));
  }, [compareMultiChildTimeline]);

  const selectedLifestyleLabel = LIFESTYLE_OPTIONS.find((o) => o.value === lifestyle)?.label || lifestyle;
  const compareLifestyleLabel =
    LIFESTYLE_OPTIONS.find((o) => o.value === compareLifestyle)?.label || compareLifestyle;

  const netPerBirthOneChild = maternityShock.enabled
    ? Math.max(
        0,
        maternityShock.prenatalAndDeliveryCost +
          maternityShock.newbornSetupCost -
          maternityShock.insuranceAndSocialBenefit
      )
    : 0;

  const handleOpenMessengerShare = () => {
    const lines = [
      `👶 Kịch bản Nuôi Con (${children.length} bé · Gói ${selectedLifestyleLabel})`,
      `• Tổng chi 0–22 tuổi (+ Thai sản): ${formatKpiMoneyVNDMillion(totalAllChildrenWithShock)}`,
      peakPoint
        ? `• Năm cao điểm (${peakPoint.year}): ~${formatTableMoneyVNDMillion(peakPoint.peakMonthlyInYear)}/tháng`
        : '',
      `• Học phí Đại học (18–21t): ${formatKpiMoneyVNDMillion(universityTotalAllChildren)} (Tích lũy sớm ~${formatTableMoneyVNDMillion(universityEarlyPlan.monthlyRequired)}/tháng)`,
    ].filter(Boolean);

    openShareModal({
      defaultMode: 'screen',
      targetSelector: '#child-scenario-capture',
      screenTitle: `Kịch bản Nuôi Con · Gói ${selectedLifestyleLabel}`,
      filenamePrefix: 'Family_OS_Kich_Ban_Nuoi_Con',
      customTextSummary: lines.join('\n'),
    });
  };

  return (
    <div className="space-y-4 sm:space-y-6 tabular-nums">
      <PageHeader
        icon={<Baby className="w-5 h-5 text-family-accent" />}
        title="Kịch bản Nuôi Con"
        helpText="Mô phỏng chi phí nuôi nhiều con / song sinh, cú sốc thai sản, kiểm tra sức chịu đựng trên dòng tiền gia đình và kế hoạch quỹ Đại học sớm. Toàn bộ thông số lưu độc lập tại đây, không thay đổi dữ liệu module khác."
        subtitle="Mô phỏng & kiểm chứng sức chịu đựng dòng tiền cho kế hoạch con cái (0–22 tuổi) — hoàn toàn độc lập với sổ quỹ thật."
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenMessengerShare}
            className="gap-1.5 border-blue-200 text-blue-700 hover:bg-blue-50"
          >
            <Share2 className="w-3.5 h-3.5" />
            Gửi Vợ/Chồng
          </Button>
        }
      />

      <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-[11px] sm:text-xs text-emerald-900">
        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          <strong>Chế độ Mô phỏng An toàn:</strong> Kịch bản chỉ đọc dòng tiền tham chiếu và lưu riêng tại trang này —{' '}
          <strong>không tự ghi hay làm thay đổi dữ liệu</strong> Ngân sách, Chi tiêu, Sổ quỹ hay Đầu tư.
        </span>
      </div>

      {/* 4 Lifestyle Scenarios Comparison Cards */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-xs sm:text-sm font-bold text-family-text uppercase tracking-wider">
            Chọn Gói Nuôi Dạy Tham Chiếu
          </h3>
          <HelpTooltip text="Bấm chọn 1 trong 4 mức sống (Cơ bản, Thoải mái, Cao cấp, Quốc tế) để mô phỏng. Hiển thị cả tổng chi trọn gói cho toàn bộ danh sách con hiện tại lẫn định mức bình quân 1 bé." />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {LIFESTYLE_OPTIONS.map((opt) => {
            const isSelected = lifestyle === opt.value;
            const stats = lifestyleComparison[opt.value];
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => handleSelectLifestyle(opt.value)}
                className={`text-left p-3 sm:p-4 rounded-2xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-white border-family-accent ring-2 ring-family-accent/25 shadow-family-sm'
                    : 'bg-white/85 border-stone-200/80 hover:border-family-accent/40 hover:bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${opt.badgeClass}`}>
                      {opt.label}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] font-bold text-family-accent">Đang chọn</span>
                    )}
                  </div>
                  <p className="text-[11px] text-family-textMuted leading-snug line-clamp-2 pt-0.5">
                    {opt.description}
                  </p>
                </div>
                <div className="pt-2 border-t border-stone-100 space-y-0.5">
                  <span className="text-[10px] text-family-textLight block">
                    Tổng {children.length} bé (0–22t{maternityShock.enabled ? ' + sinh' : ''})
                  </span>
                  <span className="text-sm sm:text-base font-extrabold text-family-text block">
                    {formatKpiMoneyVNDMillion(stats.multiTotal)}
                  </span>
                  {children.length > 1 && (
                    <span className="text-[10px] text-family-textMuted block">
                      1 bé chuẩn: {formatKpiMoneyVNDMillion(stats.single)}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Multi-child Config & Maternity Shock */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Card A: Danh sách con & Song sinh */}
        <Card className="border-stone-200/90">
          <CardHeader className="pb-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-family-text">
                <Users className="w-4 h-4 text-family-accent" /> Danh sách Con & Chế độ Song sinh
                <HelpTooltip text="Thêm từng bé theo tháng/năm sinh dự kiến hoặc bật nhanh Song sinh. Khi có từ 2 bé trở lên, hệ thống áp dụng hệ số tiết kiệm cho bé thứ 2 trở đi (tái sử dụng đồ, giảm học phí anh chị em) và gộp tổng chi phí theo từng năm dương lịch." />
              </CardTitle>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleEnableTwinsPreset}
                  className="px-2.5 py-1 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" /> Song sinh
                </button>
                <button
                  type="button"
                  onClick={handleAddChild}
                  className="px-2.5 py-1 rounded-xl bg-family-accent/10 hover:bg-family-accent/20 border border-family-accent/25 text-family-accentDark text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Thêm bé
                </button>
              </div>
            </div>
            <CardDescription className="text-xs">
              Mô phỏng 1 bé, nhiều bé sinh cách năm hoặc song sinh cùng năm.
              {growthNames.length > 0 && (
                <button
                  type="button"
                  onClick={handleSyncNamesFromChildGrowth}
                  className="ml-2 text-blue-600 hover:underline font-semibold cursor-pointer"
                >
                  (Lấy tên từ Sổ Lớn Lên)
                </button>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-2">
              {children.map((child, idx) => (
                <div
                  key={child.id}
                  className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-stone-50/80 border border-stone-200/80"
                >
                  <div className="col-span-12 sm:col-span-5">
                    <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                      Tên bé #{idx + 1}
                    </label>
                    <input
                      type="text"
                      value={child.name}
                      onChange={(e) => handleUpdateChild(child.id, { name: e.target.value })}
                      className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-family-text focus:outline-none focus:border-family-accent"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                      Tháng sinh
                    </label>
                    <select
                      aria-label={`Tháng sinh ${child.name}`}
                      value={child.birthMonth}
                      onChange={(e) =>
                        handleUpdateChild(child.id, { birthMonth: Number(e.target.value) })
                      }
                      className="w-full bg-white border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-medium text-family-text focus:outline-none focus:border-family-accent"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <option key={m} value={m}>
                          T{m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-span-5 sm:col-span-3">
                    <label className="text-[10px] font-bold text-family-textMuted block mb-0.5">
                      Năm sinh
                    </label>
                    <input
                      aria-label={`Năm sinh ${child.name}`}
                      type="number"
                      min={2024}
                      max={2045}
                      value={child.birthYear}
                      onChange={(e) =>
                        handleUpdateChild(child.id, {
                          birthYear: Math.max(2024, Math.min(2045, Number(e.target.value) || 2027)),
                        })
                      }
                      className="w-full bg-white border border-stone-200 rounded-lg px-2 py-1.5 text-xs font-semibold text-family-text focus:outline-none focus:border-family-accent"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex justify-end pt-4 sm:pt-3">
                    <button
                      type="button"
                      disabled={children.length <= 1}
                      onClick={() => handleRemoveChild(child.id)}
                      title="Xóa bé khỏi kịch bản"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-family-textMuted uppercase tracking-wider flex items-center gap-1">
                  Trần chi phí / 1 bé (triệu/tháng)
                </label>
                <input
                  type="number"
                  value={budgetCapMonthly}
                  onChange={(e) => setBudgetCapMonthly(parseNonNegativeDecimal(e.target.value))}
                  min={0}
                  max={300}
                  step="any"
                  inputMode="decimal"
                  className="w-full bg-white border border-stone-200/90 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-family-text focus:outline-none focus:border-family-accent"
                />
                <span className="text-[10px] text-family-textLight block">Nhập 0 nếu không giới hạn trần</span>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-family-textMuted uppercase tracking-wider flex items-center justify-between">
                  <span>Tiết kiệm từ bé #2</span>
                  <span className="text-family-accent font-extrabold">{secondChildDiscountPercent}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={5}
                  disabled={children.length <= 1}
                  value={secondChildDiscountPercent}
                  onChange={(e) => setSecondChildDiscountPercent(Number(e.target.value))}
                  className="w-full accent-amber-600 cursor-pointer disabled:opacity-40"
                />
                <span className="text-[10px] text-family-textLight block">
                  {children.length > 1
                    ? `Bé thứ 2+ tính ${100 - secondChildDiscountPercent}% chi phí (tái dùng đồ / giảm học phí)`
                    : 'Bật từ 2 bé trở lên để áp dụng'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Card B: Cú sốc Thai sản & Chuẩn bị đón bé */}
        <Card className="border-rose-200/80">
          <CardHeader className="pb-2.5">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-family-text">
                <HeartPulse className="w-4 h-4 text-rose-500" /> Chi phí Thai sản & Đón bé (1 lần)
                <HelpTooltip text="Dự trù các khoản chi lớn trong năm sinh nở: khám thai/NIPT, gói sinh thường/sinh mổ, đồ sơ sinh ban đầu và trừ đi khoản bù từ BHXH thai sản / bảo hiểm tư nhân." />
              </CardTitle>
              <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={maternityShock.enabled}
                  onChange={(e) =>
                    setMaternityShock((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="rounded border-stone-300 text-rose-600 focus:ring-rose-500"
                />
                <span>Tính vào năm sinh</span>
              </label>
            </div>
            <CardDescription className="text-xs">
              Lạm phát tham chiếu: Giáo dục <strong>{eduInflation}%</strong> · Y tế{' '}
              <strong>{medInflation}%</strong> · Chung <strong>{genInflation}%</strong>/năm.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 ${!maternityShock.enabled ? 'opacity-50 pointer-events-none' : ''}`}>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-family-textMuted uppercase block">
                  Khám thai & Gói sinh (triệu/bé)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={maternityShock.prenatalAndDeliveryCost}
                  onChange={(e) =>
                    setMaternityShock((prev) => ({
                      ...prev,
                      prenatalAndDeliveryCost: parseNonNegativeDecimal(e.target.value),
                    }))
                  }
                  className="w-full bg-white border border-stone-200 rounded-xl px-2.5 py-2 text-xs font-bold text-family-text focus:outline-none focus:border-family-accent"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-family-textMuted uppercase block">
                  Đồ sơ sinh / Nôi cũi (triệu)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={maternityShock.newbornSetupCost}
                  onChange={(e) =>
                    setMaternityShock((prev) => ({
                      ...prev,
                      newbornSetupCost: parseNonNegativeDecimal(e.target.value),
                    }))
                  }
                  className="w-full bg-white border border-stone-200 rounded-xl px-2.5 py-2 text-xs font-bold text-family-text focus:outline-none focus:border-family-accent"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-emerald-700 uppercase block">
                  Bù BHXH & Bảo hiểm (triệu/bé)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  inputMode="decimal"
                  value={maternityShock.insuranceAndSocialBenefit}
                  onChange={(e) =>
                    setMaternityShock((prev) => ({
                      ...prev,
                      insuranceAndSocialBenefit: parseNonNegativeDecimal(e.target.value),
                    }))
                  }
                  className="w-full bg-emerald-50/50 border border-emerald-200 rounded-xl px-2.5 py-2 text-xs font-bold text-emerald-800 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="text-family-textMuted">Chi ròng cần chuẩn bị (1 bé): </span>
                <strong className="text-rose-700">{formatTableMoneyVNDMillion(netPerBirthOneChild)}</strong>
              </div>
              <div>
                <span className="text-family-textMuted">Tổng cho {children.length} bé: </span>
                <strong className="text-rose-800">{formatTableMoneyVNDMillion(totalMaternityShockAll)}</strong>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Capturable Report Block */}
      <div id="child-scenario-capture" className="space-y-4 sm:space-y-6 rounded-2xl">
        {/* 4 KPI Highlights */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 stagger-grid">
          <Card isKpi className="border-l-family-accent">
            <CardHeader>
              <div className="uppercase tracking-wider font-bold text-[11px] text-family-textMuted flex items-center gap-1.5">
                <Coins className="w-4 h-4 text-family-accent" /> Tổng chi {children.length} bé (0–22t)
                <HelpTooltip text="Tổng toàn bộ chi phí nuôi tất cả các bé trong danh sách đến 22 tuổi (đã tính lạm phát + chi phí sinh nở ròng)." />
              </div>
              <CardTitle className="text-xl mt-1">
                {formatKpiMoneyVNDMillion(totalAllChildrenWithShock)}
              </CardTitle>
              <p className="text-[11px] text-family-textMuted mt-0.5">
                Gói {selectedLifestyleLabel} · Sinh từ T{birthMonth}/{birthYear}
              </p>
            </CardHeader>
          </Card>

          <Card isKpi className="border-l-amber-500">
            <CardHeader>
              <div className="uppercase tracking-wider font-bold text-[11px] text-family-textMuted flex items-center gap-1.5">
                <Settings2 className="w-4 h-4 text-amber-600" /> Đỉnh áp lực tháng
                <HelpTooltip text="Tháng có chi phí nuôi con cao nhất trong toàn bộ hành trình khi các bé đi học/vào đại học cùng lúc." />
              </div>
              <CardTitle className="text-xl mt-1 text-amber-800">
                {peakPoint ? `${formatTableMoneyVNDMillion(peakPoint.peakMonthlyInYear)}/tháng` : '—'}
              </CardTitle>
              <p className="text-[11px] text-family-textMuted mt-0.5 truncate" title={peakPoint?.childrenAgesSummary}>
                {peakPoint ? `Năm ${peakPoint.year} (${peakPoint.childrenAgesSummary})` : ''}
              </p>
            </CardHeader>
          </Card>

          <Card isKpi className="border-l-purple">
            <CardHeader>
              <div className="uppercase tracking-wider font-bold text-[11px] text-family-textMuted flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4 text-purple-700" /> Đại học (18–21 tuổi)
                <HelpTooltip text="Tổng chi phí 4 năm Đại học của các con và ước tính mức trích góp sớm hàng tháng ngay từ năm quan sát để không bị sốc dòng tiền." />
              </div>
              <CardTitle className="text-xl mt-1 text-purple-900">
                {formatKpiMoneyVNDMillion(universityTotalAllChildren)}
              </CardTitle>
              <p className="text-[11px] text-purple-700 font-semibold mt-0.5">
                Tích lũy sớm: ~{formatTableMoneyVNDMillion(universityEarlyPlan.monthlyRequired)}/tháng
              </p>
            </CardHeader>
          </Card>

          <Card isKpi className="border-l-green">
            <CardHeader>
              <div className="uppercase tracking-wider font-bold text-[11px] text-family-textMuted flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-700" /> Sức chịu đựng dòng tiền
                <HelpTooltip text="Đọc dữ liệu Thu nhập & Thặng dư Đầu tư/Tiết kiệm dự phóng hiện có của gia đình (chỉ đọc) để kiểm tra mức độ vừa vặn với thu nhập." />
              </div>
              {affordabilityMetrics ? (
                <>
                  <CardTitle
                    className={`text-lg mt-1 ${
                      affordabilityMetrics.deficitYearsCount > 0
                        ? 'text-red-700'
                        : affordabilityMetrics.worstYear.sharePercent > 35
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                    }`}
                  >
                    {affordabilityMetrics.deficitYearsCount > 0
                      ? `Vượt thặng dư (${affordabilityMetrics.deficitYearsCount} năm)`
                      : affordabilityMetrics.worstYear.sharePercent > 35
                        ? 'Khá căng (cần cân đối)'
                        : 'An toàn trong tầm tay'}
                  </CardTitle>
                  <p className="text-[11px] text-family-textMuted mt-0.5">
                    Cao nhất {affordabilityMetrics.worstYear.sharePercent.toFixed(1)}% thu nhập ({affordabilityMetrics.worstYear.year})
                  </p>
                </>
              ) : (
                <>
                  <CardTitle className="text-base mt-1 text-stone-600">Ngoài khung dự phóng</CardTitle>
                  <p className="text-[11px] text-family-textMuted mt-0.5">
                    Mốc sinh nằm sau năm kết thúc dự phóng ({state.profile?.planningEndYear})
                  </p>
                </>
              )}
            </CardHeader>
          </Card>
        </div>

        {/* Comparison Diff & Early Fund Calculator */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card 1: Side-by-side Scenario Diff */}
          <Card className="border-indigo-200/80 bg-gradient-to-br from-white to-indigo-50/25">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-indigo-950">
                  <GitCompare className="w-4 h-4 text-indigo-600" /> So sánh 2 Kịch bản đối chiếu
                  <HelpTooltip text="Đặt kịch bản bạn đang chỉnh cạnh một gói chuẩn khác để thấy ngay mức chênh lệch tiền mỗi năm, tháng đỉnh và toàn bộ hành trình 0–22 tuổi." />
                </CardTitle>
                <select
                  aria-label="Chọn gói đối chiếu"
                  value={compareLifestyle}
                  onChange={(e) => setCompareLifestyle(e.target.value as ChildLifestyle)}
                  className="bg-white border border-indigo-200 rounded-xl px-2.5 py-1 text-xs font-bold text-indigo-800 focus:outline-none"
                >
                  {LIFESTYLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      So với: {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white border border-indigo-100">
                  <span className="text-[10px] text-family-textMuted block">
                    Đang chọn ({selectedLifestyleLabel})
                  </span>
                  <strong className="text-sm font-extrabold text-family-accent block mt-0.5">
                    {formatKpiMoneyVNDMillion(totalAllChildrenWithShock)}
                  </strong>
                  <span className="text-[10px] text-family-textMuted">
                    Đỉnh: {peakPoint ? `${formatTableMoneyVNDMillion(peakPoint.peakMonthlyInYear)}/tháng` : '—'}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-stone-200/80">
                  <span className="text-[10px] text-family-textMuted block">
                    Đối chiếu ({compareLifestyleLabel})
                  </span>
                  <strong className="text-sm font-extrabold text-family-text block mt-0.5">
                    {formatKpiMoneyVNDMillion(compareTotalCost)}
                  </strong>
                  <span className="text-[10px] text-family-textMuted">
                    Đỉnh: {formatTableMoneyVNDMillion(comparePeakMonthly)}/tháng
                  </span>
                </div>
              </div>
              {(() => {
                const diffTotal = totalAllChildrenWithShock - compareTotalCost;
                const diffMonthlyAvg =
                  multiChildTimeline.length > 0
                    ? diffTotal / (multiChildTimeline.length * 12)
                    : 0;
                return (
                  <div className="px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200/60 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-indigo-900 font-medium">
                      Chênh lệch ({selectedLifestyleLabel} vs {compareLifestyleLabel}):
                    </span>
                    <strong className={diffTotal > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                      {diffTotal >= 0 ? '+' : ''}
                      {formatKpiMoneyVNDMillion(diffTotal)} ({diffMonthlyAvg >= 0 ? '+' : ''}
                      {formatTableMoneyVNDMillion(diffMonthlyAvg)}/tháng BQ)
                    </strong>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Card 2: Read-only Early Fund Calculator */}
          <Card className="border-emerald-200/80 bg-gradient-to-br from-white to-emerald-50/25">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-emerald-950">
                  <PiggyBank className="w-4 h-4 text-emerald-600" /> Dự tính Tích lũy Sớm (Độc lập)
                  <HelpTooltip text="Tính toán thử số tiền cần trích mỗi tháng từ năm quan sát hiện tại để chuẩn bị sẵn cho mốc Đón Bé và Quỹ Đại Học mà không tạo sổ quỹ làm ảnh hưởng dữ liệu thật." />
                </CardTitle>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-family-textMuted">
                  <span>Lãi thử nghiệm:</span>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step="any"
                    inputMode="decimal"
                    value={previewReturnAnnual}
                    onChange={(e) => setPreviewReturnAnnual(parseNonNegativeDecimal(e.target.value))}
                    className="w-16 bg-white border border-emerald-200 rounded-lg px-2 py-0.5 text-xs font-bold text-emerald-800 text-right focus:outline-none"
                  />
                  <span>%/năm</span>
                </label>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white border border-rose-100">
                  <span className="text-[10px] font-bold text-rose-700 uppercase block">
                    Quỹ Đón Bé ({earliestBirthYear})
                  </span>
                  <div className="text-sm font-extrabold text-family-text mt-0.5">
                    {formatTableMoneyVNDMillion(maternityEarlyPlan.monthlyRequired)}/tháng
                  </div>
                  <span className="text-[10px] text-family-textMuted block mt-0.5">
                    Trong {yearsUntilBirth} năm để đủ {formatTableMoneyVNDMillion(totalMaternityShockAll)}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-emerald-100">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                    Quỹ Đại học sớm ({earliestBirthYear + 18})
                  </span>
                  <div className="text-sm font-extrabold text-family-text mt-0.5">
                    {formatTableMoneyVNDMillion(universityEarlyPlan.monthlyRequired)}/tháng
                  </div>
                  <span className="text-[10px] text-family-textMuted block mt-0.5">
                    Lãi kép gánh giúp{' '}
                    <strong className="text-emerald-700">
                      {formatKpiMoneyVNDMillion(universityEarlyPlan.projectedInterestEarned)}
                    </strong>
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-family-textMuted flex items-center justify-between px-1">
                <span>Tổng cần để dành sớm cả 2 mục tiêu từ năm {observedYear}:</span>
                <strong className="text-emerald-800">
                  {formatTableMoneyVNDMillion(
                    maternityEarlyPlan.monthlyRequired + universityEarlyPlan.monthlyRequired
                  )}
                  /tháng
                </strong>
              </div>
            </CardContent>
          </Card>
        </div>

        <WarningBox
          type="info"
          message={
            budgetCapMonthly > 0
              ? `Đang mô phỏng cho ${children.length} bé theo gói ${selectedLifestyleLabel}${hasCustomOverrides ? ' (đã tùy chỉnh)' : ''}, trần ${formatTableMoneyVNDMillion(budgetCapMonthly)}/tháng/bé, lạm phát giáo dục ${eduInflation}%/năm & chung ${genInflation}%/năm.`
              : `Đang mô phỏng cho ${children.length} bé theo gói ${selectedLifestyleLabel}${hasCustomOverrides ? ' (đã tùy chỉnh)' : ''}, không giới hạn trần chi phí tháng.`
          }
        />

        {/* Charts Card */}
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  Biểu đồ Dự phóng Chi phí & Dòng tiền Gia đình
                  <HelpTooltip text="Chuyển đổi giữa góc nhìn Tổng các con theo năm dương lịch (đối chiếu đường Thặng dư Đầu tư + Tiết kiệm dự kiến) và Cơ cấu chi tiết theo từng độ tuổi 0–22." />
                </CardTitle>
                <CardDescription>
                  {chartView === 'multi_year'
                    ? 'Cột chồng chi phí năm của tất cả các bé vs Đường thặng dư tích lũy dự kiến (chỉ đọc).'
                    : 'Cơ cấu từng khoản mục qua các độ tuổi của 1 bé chuẩn kèm đường Trần ngân sách.'}
                </CardDescription>
              </div>
              <div className="inline-flex bg-stone-100 p-0.5 rounded-xl border border-stone-200 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setChartView('multi_year')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    chartView === 'multi_year'
                      ? 'bg-white text-family-accent shadow-2xs'
                      : 'text-family-textMuted hover:text-family-text'
                  }`}
                >
                  Dòng tiền Nhiều con (Năm)
                </button>
                <button
                  type="button"
                  onClick={() => setChartView('single_age')}
                  className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                    chartView === 'single_age'
                      ? 'bg-white text-family-accent shadow-2xs'
                      : 'text-family-textMuted hover:text-family-text'
                  }`}
                >
                  Cơ cấu theo Tuổi (1 bé)
                </button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-72 sm:h-80">
            {chartView === 'multi_year' ? (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={multiYearChartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120, 86, 52, 0.08)" />
                  <XAxis dataKey="year" stroke="#6b584b" fontSize={11} />
                  <YAxis tickFormatter={(v) => formatAxisMoneyVNDMillion(v)} fontSize={11} stroke="#947e6e" />
                  <Tooltip
                    wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                    formatter={(value: any, name: any) => [
                      value === null ? 'Ngoài khung dự phóng' : formatTooltipMoneyVNDMillion(value as number),
                      name,
                    ]}
                    labelFormatter={(yr, payload) => {
                      const info = payload?.[0]?.payload?.childrenAgesSummary;
                      return `Năm ${yr}${info ? ` (${info})` : ''}`;
                    }}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid rgba(120, 86, 52, 0.16)',
                      borderRadius: '14px',
                      boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Bar dataKey="Ăn uống" stackId="child" fill="#f59e0b" />
                  <Bar dataKey="Học tập & Ngoại ngữ" stackId="child" fill="#3b82f6" />
                  <Bar dataKey="Y tế & Đồ dùng" stackId="child" fill="#10b981" />
                  <Bar dataKey="Trải nghiệm & Lập nghiệp" stackId="child" fill="#8b5cf6" />
                  <Bar dataKey="Thai sản năm sinh" stackId="child" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="Thặng dư ĐT+TK dự kiến"
                    stroke="#0f766e"
                    strokeWidth={2.5}
                    dot={{ r: 2.5 }}
                    connectNulls={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={childCostData} margin={{ top: 12, right: 16, left: 0, bottom: 18 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120, 86, 52, 0.08)" />
                  <XAxis
                    dataKey="age"
                    stroke="#6b584b"
                    fontSize={10}
                    label={{ value: 'Tuổi con (1 bé chuẩn)', position: 'insideBottom', offset: -10, fontSize: 10 }}
                  />
                  <YAxis tickFormatter={(v) => formatAxisMoneyVNDMillion(v)} fontSize={11} stroke="#947e6e" />
                  <Tooltip
                    wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                    formatter={(value: any, name: any) => [
                      `${formatTooltipMoneyVNDMillion(value as number)}/tháng`,
                      name,
                    ]}
                    labelFormatter={(age) => `Con ${age} tuổi (Năm ${birthYear + Number(age)})`}
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      border: '1px solid rgba(120, 86, 52, 0.16)',
                      borderRadius: '14px',
                      boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Area type="monotone" dataKey="stackedFood" name="Ăn uống" stackId="1" stroke="#d97706" fill="#f59e0b" fillOpacity={0.75} />
                  <Area type="monotone" dataKey="stackedEdu" name="Học tập & Ngoại ngữ" stackId="1" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.7} />
                  <Area type="monotone" dataKey="stackedHealthSupplies" name="Y tế & Đồ dùng" stackId="1" stroke="#059669" fill="#10b981" fillOpacity={0.7} />
                  <Area type="monotone" dataKey="stackedExpPostGrad" name="Trải nghiệm & Lập nghiệp" stackId="1" stroke="#7c3aed" fill="#8b5cf6" fillOpacity={0.7} />
                  {budgetCapMonthly > 0 && (
                    <ReferenceLine
                      y={budgetCapMonthly}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: `Trần ${budgetCapMonthly} triệu`, position: 'insideTopRight', fill: '#dc2626', fontSize: 10 }}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Per-Stage Custom Editor */}
      <Card className="border-amber-200/80">
        <CardHeader className="pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-family-text">
                <SlidersHorizontal className="w-4 h-4 text-family-accent" />
                Điều chỉnh Định mức từng Giai đoạn (triệu/tháng/bé gốc)
                <HelpTooltip text="Chỉnh sửa trực tiếp mức chi tiêu gốc (trước lạm phát, hỗ trợ tới 3 số lẻ theo đơn vị triệu) cho từng bậc học theo thực tế gia đình bạn. Bấm Khôi phục để về chuẩn của gói đang chọn." />
              </CardTitle>
              <CardDescription className="text-xs mt-0.5">
                Đang áp dụng gói <strong>{selectedLifestyleLabel}</strong>
                {hasCustomOverrides ? ' (đã có tùy chỉnh riêng)' : ' (mặc định theo gói)'}.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {hasCustomOverrides && (
                <button
                  type="button"
                  onClick={() => setStageOverrides({})}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Khôi phục mặc định
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsEditingStages((v) => !v)}
                className="px-2.5 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-family-text text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                {isEditingStages ? (
                  <>
                    Thu gọn <ChevronUp className="w-3.5 h-3.5" />
                  </>
                ) : (
                  <>
                    Mở chỉnh sửa <ChevronDown className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </CardHeader>
        {isEditingStages && (
          <CardContent className="pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {CHILD_STAGE_META.map((stage) => {
                const baseStage = defaultStageCosts[stage.key];
                const override = stageOverrides[stage.key] || {};
                const stageTotal = COST_FIELDS.reduce(
                  (sum, f) => sum + (override[f.key] ?? baseStage[f.key]),
                  0
                );

                return (
                  <div
                    key={stage.key}
                    className="p-3 rounded-2xl bg-stone-50/80 border border-stone-200/80 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-200/70">
                      <div>
                        <div className="text-xs font-bold text-family-text">{stage.label}</div>
                        <div className="text-[10px] text-family-textMuted">{stage.ageRangeLabel}</div>
                      </div>
                      <span className="text-xs font-extrabold text-family-accent">
                        {formatTableMoneyVNDMillion(stageTotal)}/tháng
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {COST_FIELDS.filter((f) =>
                        stage.key === 'postgrad' ? f.key === 'postGradSupport' : f.key !== 'postGradSupport'
                      ).map((field) => {
                        const currentVal = roundMillion(override[field.key] ?? baseStage[field.key]);
                        const isOverridden = override[field.key] !== undefined;
                        return (
                          <div key={field.key} className="space-y-0.5">
                            <label className="text-[10px] font-semibold text-family-textMuted flex items-center justify-between">
                              <span>{field.label}</span>
                              {isOverridden && (
                                <span className="text-[9px] text-family-accent font-bold">Đã sửa</span>
                              )}
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              inputMode="decimal"
                              value={currentVal}
                              onChange={(e) => handleStageCostChange(stage.key, field.key, e.target.value)}
                              className={`w-full h-8 px-2.5 rounded-lg border text-xs font-bold text-right focus:outline-none focus:border-family-accent ${
                                isOverridden
                                  ? 'bg-amber-50/70 border-amber-300 text-amber-900'
                                  : 'bg-white border-stone-200 text-family-text'
                              }`}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        )}
      </Card>

      {/* Breakdown Table */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                Chi tiết phân rã chi phí nuôi con hàng năm
                <HelpTooltip text="Xem bảng tổng hợp theo từng năm dương lịch cho tất cả các con (kèm đối chiếu thu nhập dự kiến), hoặc bảng phân rã đầy đủ 7 cấu phần (gồm cả Đồ dùng) cho 1 bé chuẩn từ 0–22 tuổi." />
              </CardTitle>
              <CardDescription>
                {tableView === 'multi_year'
                  ? `Bảng tổng hợp dòng tiền nuôi ${children.length} bé theo từng năm dương lịch (Đơn vị: triệu VND / tỷ VND).`
                  : 'Định mức chi tiêu hàng tháng cho từng cấu phần của 1 bé chuẩn (gồm Đồ dùng, đã tính lạm phát).'}
              </CardDescription>
            </div>
            <div className="inline-flex bg-stone-100 p-0.5 rounded-xl border border-stone-200 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setTableView('multi_year')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  tableView === 'multi_year'
                    ? 'bg-white text-family-accent shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                Tổng hợp theo Năm
              </button>
              <button
                type="button"
                onClick={() => setTableView('single_age')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  tableView === 'single_age'
                    ? 'bg-white text-family-accent shadow-2xs'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                Chi tiết 1 bé (0–22t)
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {tableView === 'multi_year' ? (
            <table className="w-full text-left text-xs border-collapse min-w-[740px]">
              <thead>
                <tr className="border-b border-family-accent/10 text-family-textMuted font-bold bg-stone-50">
                  <th className="p-2.5 sm:p-3">Năm</th>
                  <th className="p-2.5 sm:p-3">Độ tuổi các bé</th>
                  <th className="p-2.5 sm:p-3 text-right">Đỉnh/tháng</th>
                  <th className="p-2.5 sm:p-3 text-right">Nuôi con/năm</th>
                  <th className="p-2.5 sm:p-3 text-right">Thai sản ròng</th>
                  <th className="p-2.5 sm:p-3 text-right bg-amber-50/50">Tổng chi năm</th>
                  <th className="p-2.5 sm:p-3 text-right">% Thu nhập DK</th>
                </tr>
              </thead>
              <tbody>
                {multiChildTimeline.map((row) => {
                  const proj = projectionByYear.get(row.year);
                  const incomeShare =
                    proj && proj.incomeYearly > 0
                      ? (row.totalYearlyWithShock / proj.incomeYearly) * 100
                      : null;
                  return (
                    <tr key={row.year} className="border-b border-stone-100 hover:bg-stone-50/70">
                      <td className="p-2.5 sm:p-3 font-bold text-family-text">{row.year}</td>
                      <td className="p-2.5 sm:p-3 text-family-textMuted">{row.childrenAgesSummary}</td>
                      <td className="p-2.5 sm:p-3 text-right font-semibold text-family-accent">
                        {formatTableMoneyVNDMillion(row.peakMonthlyInYear)}
                      </td>
                      <td className="p-2.5 sm:p-3 text-right">
                        {formatTableMoneyVNDMillion(row.recurringYearly)}
                      </td>
                      <td className="p-2.5 sm:p-3 text-right text-rose-700 font-medium">
                        {row.maternityNetShock > 0 ? formatTableMoneyVNDMillion(row.maternityNetShock) : '—'}
                      </td>
                      <td className="p-2.5 sm:p-3 text-right font-bold bg-amber-50/30">
                        {formatTableMoneyVNDMillion(row.totalYearlyWithShock)}
                      </td>
                      <td className="p-2.5 sm:p-3 text-right font-semibold">
                        {incomeShare !== null ? (
                          <span className={incomeShare > 35 ? 'text-amber-700' : 'text-emerald-700'}>
                            {incomeShare.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="text-stone-400">Ngoài khung</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs border-collapse min-w-[780px]">
              <thead>
                <tr className="border-b border-family-accent/10 text-family-textMuted font-bold bg-stone-50">
                  <th className="p-2.5 sm:p-3">Tuổi</th>
                  <th className="p-2.5 sm:p-3">Năm</th>
                  <th className="p-2.5 sm:p-3">Ăn uống</th>
                  <th className="p-2.5 sm:p-3">Học tập</th>
                  <th className="p-2.5 sm:p-3">Ngoại ngữ</th>
                  <th className="p-2.5 sm:p-3">Y tế</th>
                  <th className="p-2.5 sm:p-3">Đồ dùng</th>
                  <th className="p-2.5 sm:p-3">Trải nghiệm</th>
                  <th className="p-2.5 sm:p-3">Lập nghiệp</th>
                  <th className="p-2.5 sm:p-3 text-right bg-amber-50/50">Tổng/tháng</th>
                  <th className="p-2.5 sm:p-3 text-right">Tổng/năm</th>
                </tr>
              </thead>
              <tbody>
                {childCostData.map((d) => (
                  <tr key={d.age} className="border-b border-stone-100 hover:bg-stone-50/70">
                    <td className="p-2.5 sm:p-3 font-bold text-family-text">{d.age} tuổi</td>
                    <td className="p-2.5 sm:p-3 text-family-textMuted">{d.year}</td>
                    <td className="p-2.5 sm:p-3">{d.food.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.education.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.englishSkills.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.healthcare.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.clothesSupplies.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.travelExperience.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3">{d.postGradSupport.toFixed(1)}</td>
                    <td className="p-2.5 sm:p-3 text-right font-bold text-family-accent bg-amber-50/30">
                      {formatTableMoneyVNDMillion(d['Chi phí tháng'])}
                    </td>
                    <td className="p-2.5 sm:p-3 text-right font-semibold">
                      {formatTableMoneyVNDMillion(d['Chi phí năm'])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
