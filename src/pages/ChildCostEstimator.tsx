import React, { useState, useMemo } from 'react';
import { useAppContext } from '../context/AppContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import { PageHeader } from '../components/ui/PageHeader';
import { WarningBox } from '../components/ui/WarningBox';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import {
  calculateChildCost,
  CHILD_STAGE_META,
  getDefaultStageCosts,
  RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE,
  type ChildStageBaseCosts,
  type ChildStageKey,
} from '../engines/childEngine';
import {
  formatTableMoneyVNDMillion,
  formatKpiMoneyVNDMillion,
  formatAxisMoneyVNDMillion,
  formatTooltipMoneyVNDMillion,
} from '../utils/format';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Baby, GraduationCap, Coins, Settings2, RotateCcw, SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import type { TimelinePeriod } from '../types/finance';
import type { ChildLifestyle } from '../types/child';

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

export const ChildCostEstimator: React.FC = () => {
  const { state, updateToolConfig } = useAppContext();
  const config = state.toolConfigs?.childCostEstimator || {};

  const [birthMonth, setBirthMonth] = useState<number>(config.birthMonth ?? 10);
  const [birthYear, setBirthYear] = useState<number>(config.birthYear ?? 2031);
  const initialLifestyle: ChildLifestyle = (config.lifestyle as ChildLifestyle) ?? 'premium';
  const [lifestyle, setLifestyle] = useState<ChildLifestyle>(initialLifestyle);
  const [budgetCapMonthly, setBudgetCapMonthly] = useState<number>(
    config.budgetCapMonthly ?? RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[initialLifestyle] ?? 75
  );
  const [stageOverrides, setStageOverrides] = useState<
    Partial<Record<ChildStageKey, Partial<ChildStageBaseCosts>>>
  >(config.stageOverrides ?? {});
  const [isEditingStages, setIsEditingStages] = useState<boolean>(true);

  React.useEffect(() => {
    const handler = setTimeout(() => {
      updateToolConfig('childCostEstimator', {
        birthMonth,
        birthYear,
        lifestyle,
        budgetCapMonthly,
        stageOverrides,
      });
    }, 400);
    return () => clearTimeout(handler);
  }, [birthMonth, birthYear, lifestyle, budgetCapMonthly, stageOverrides]);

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
    const parsed = rawVal === '' ? 0 : Math.max(0, Number(rawVal));
    if (Number.isNaN(parsed)) return;

    setStageOverrides((prev) => ({
      ...prev,
      [stageKey]: {
        ...(prev[stageKey] || {}),
        [field]: parsed,
      },
    }));
  };

  const hasCustomOverrides = Object.keys(stageOverrides).length > 0;

  const childAgeRange = useMemo(() => Array.from({ length: 23 }, (_, i) => i), []);

  // Compare total 0-22 cost across all 4 lifestyle tiers so differences are immediately visible
  const lifestyleComparison = useMemo(() => {
    const result: Record<ChildLifestyle, number> = {
      basic: 0,
      comfortable: 0,
      premium: 0,
      international: 0,
    };
    LIFESTYLE_OPTIONS.forEach((opt) => {
      let sum = 0;
      childAgeRange.forEach((age) => {
        const mockPeriod: TimelinePeriod = {
          index: age * 12,
          key: `${birthYear + age}-${String(birthMonth).padStart(2, '0')}`,
          month: birthMonth,
          year: birthYear + age,
          husbandAge: state.profile.husbandAgeAtStart + (birthYear - state.profile.planningStartYear) + age,
          wifeAge: state.profile.wifeAgeAtStart + (birthYear - state.profile.planningStartYear) + age,
        };
        const cost = calculateChildCost({
          period: mockPeriod,
          childBirthMonth: birthMonth,
          childBirthYear: birthYear,
          lifestyle: opt.value,
          budgetCapMonthly: RECOMMENDED_BUDGET_CAP_BY_LIFESTYLE[opt.value],
          educationInflationAnnual: state.assumptions.educationInflationRateAnnual,
          healthInflationAnnual: state.assumptions.medicalInflationRateAnnual,
          generalInflationAnnual: state.assumptions.generalInflationRateAnnual,
        });
        sum += Math.round(cost.totalYearly);
      });
      result[opt.value] = sum;
    });
    return result;
  }, [birthMonth, birthYear, childAgeRange, state.assumptions, state.profile]);

  const childCostData = useMemo(() => {
    return childAgeRange.map((age) => {
      const mockPeriod: TimelinePeriod = {
        index: age * 12,
        key: `${birthYear + age}-${String(birthMonth).padStart(2, '0')}`,
        month: birthMonth,
        year: birthYear + age,
        husbandAge: state.profile.husbandAgeAtStart + (birthYear - state.profile.planningStartYear) + age,
        wifeAge: state.profile.wifeAgeAtStart + (birthYear - state.profile.planningStartYear) + age,
      };

      const cost = calculateChildCost({
        period: mockPeriod,
        childBirthMonth: birthMonth,
        childBirthYear: birthYear,
        lifestyle,
        budgetCapMonthly,
        educationInflationAnnual: state.assumptions.educationInflationRateAnnual,
        healthInflationAnnual: state.assumptions.medicalInflationRateAnnual,
        generalInflationAnnual: state.assumptions.generalInflationRateAnnual,
        stageOverrides,
      });

      return {
        age,
        year: birthYear + age,
        'Chi phí tháng': Math.round(cost.totalMonthly * 10) / 10,
        'Chi phí năm': Math.round(cost.totalYearly),
        food: cost.food,
        education: cost.education,
        englishSkills: cost.englishSkills,
        healthcare: cost.healthcare,
        clothesSupplies: cost.clothesSupplies,
        travelExperience: cost.travelExperience,
        universityFund: cost.universityFund,
        postGradSupport: cost.postGradSupport,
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
    state.assumptions,
    state.profile,
  ]);

  const totalCumulativeCost = childCostData.reduce((sum, item) => sum + item['Chi phí năm'], 0);
  const universityTotal = childCostData
    .filter((d) => d.age >= 18 && d.age <= 21)
    .reduce((sum, item) => sum + item['Chi phí năm'], 0);

  const selectedLifestyleLabel = LIFESTYLE_OPTIONS.find((o) => o.value === lifestyle)?.label || lifestyle;

  return (
    <div className="space-y-4 sm:space-y-6 tabular-nums">
      <PageHeader
        icon={<Baby className="w-5 h-5 text-family-accent" />}
        title="Kịch bản Nuôi Con"
        helpText="So sánh 4 gói lối sống (Cơ bản, Thoải mái, Cao cấp, Quốc tế) và tùy chỉnh định mức từng giai đoạn từ 0 đến 22 tuổi."
        subtitle="Mô phỏng và tùy chỉnh chi phí nuôi con theo từng bậc học — đã tính gộp lạm phát giáo dục & y tế."
      />

      {/* 4 Lifestyle Scenarios Comparison Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {LIFESTYLE_OPTIONS.map((opt) => {
          const isSelected = lifestyle === opt.value;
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
              <div className="pt-2 border-t border-stone-100">
                <span className="text-[10px] text-family-textLight block">Ước tính 0-22 tuổi</span>
                <span className="text-sm sm:text-base font-extrabold text-family-text">
                  {formatKpiMoneyVNDMillion(lifestyleComparison[opt.value])}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Input Panel */}
      <Card className="border-stone-200/90">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-family-text">
            <Settings2 className="w-4 h-4 text-family-accent" /> Tham số chung & Trần ngân sách
            <HelpTooltip text="Chọn tháng/năm sinh dự kiến và trần chi phí tối đa mỗi tháng (nhập 0 nếu không muốn giới hạn trần)." />
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-family-textMuted uppercase tracking-wider">Tháng sinh dự kiến</label>
              <select
                value={birthMonth}
                onChange={(e) => setBirthMonth(Number(e.target.value))}
                className="w-full bg-white border border-stone-200/90 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-family-text focus:outline-none focus:border-family-accent"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>Tháng {m}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-family-textMuted uppercase tracking-wider">Năm sinh dự kiến</label>
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(Number(e.target.value))}
                min={2024}
                max={2045}
                className="w-full bg-white border border-stone-200/90 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-family-text focus:outline-none focus:border-family-accent"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-family-textMuted uppercase tracking-wider">
                Trần chi phí (triệu/tháng, 0 = không trần)
              </label>
              <input
                type="number"
                value={budgetCapMonthly}
                onChange={(e) => setBudgetCapMonthly(Math.max(0, Number(e.target.value)))}
                min={0}
                max={300}
                step={5}
                className="w-full bg-white border border-stone-200/90 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-family-text focus:outline-none focus:border-family-accent"
              />
            </div>
          </div>
          <div className="mt-3 text-[11px] text-family-textMuted flex items-center gap-1.5">
            <span>💡</span>
            <span>
              Lạm phát Giáo dục: <strong>{state.assumptions.educationInflationRateAnnual}%</strong> · Y tế:{' '}
              <strong>{state.assumptions.medicalInflationRateAnnual}%</strong> · Chung:{' '}
              <strong>{state.assumptions.generalInflationRateAnnual}%</strong> (từ Cài đặt Giả định)
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Per-Stage Custom Editor */}
      <Card className="border-amber-200/80">
        <CardHeader className="pb-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm sm:text-base flex items-center gap-2 text-family-text">
                <SlidersHorizontal className="w-4 h-4 text-family-accent" />
                Điều chỉnh Định mức từng Giai đoạn (triệu/tháng gốc)
                <HelpTooltip text="Chỉnh sửa trực tiếp mức chi tiêu gốc (trước lạm phát) cho từng bậc học theo thực tế gia đình bạn. Để trống hoặc bấm Khôi phục để về chuẩn của gói đang chọn." />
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
                        {stageTotal.toFixed(1)} triệu/tháng
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {COST_FIELDS.filter((f) =>
                        stage.key === 'postgrad' ? f.key === 'postGradSupport' : f.key !== 'postGradSupport'
                      ).map((field) => {
                        const currentVal = override[field.key] ?? baseStage[field.key];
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
                              step={0.5}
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

      {/* KPI Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 stagger-grid">
        <Card isKpi className="border-l-family-accent">
          <CardHeader>
            <CardDescription className="uppercase tracking-wider font-bold text-xs flex items-center gap-1.5">
              <Baby className="w-4 h-4 text-family-accent" /> Mốc sinh con dự kiến
            </CardDescription>
            <CardTitle className="text-xl mt-1">Tháng {birthMonth}/{birthYear}</CardTitle>
          </CardHeader>
        </Card>

        <Card isKpi className="border-l-green">
          <CardHeader>
            <CardDescription className="uppercase tracking-wider font-bold text-xs flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-green-700" /> Tổng chi nuôi con (0-22 tuổi)
            </CardDescription>
            <CardTitle className="text-xl mt-1">{formatKpiMoneyVNDMillion(totalCumulativeCost)}</CardTitle>
          </CardHeader>
        </Card>

        <Card isKpi className="border-l-purple">
          <CardHeader>
            <CardDescription className="uppercase tracking-wider font-bold text-xs flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-purple-700" /> Tổng chi phí Đại Học (18-21 tuổi)
            </CardDescription>
            <CardTitle className="text-xl mt-1">{formatKpiMoneyVNDMillion(universityTotal)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      <WarningBox
        type="info"
        message={
          budgetCapMonthly > 0
            ? `Đang mô phỏng theo gói ${selectedLifestyleLabel}${hasCustomOverrides ? ' (đã tùy chỉnh)' : ''}, đã tính gộp lạm phát giáo dục ${state.assumptions.educationInflationRateAnnual}%/năm và lạm phát chung ${state.assumptions.generalInflationRateAnnual}%/năm. Trần chi phí tháng: ${budgetCapMonthly} triệu/tháng.`
            : `Đang mô phỏng theo gói ${selectedLifestyleLabel}${hasCustomOverrides ? ' (đã tùy chỉnh)' : ''}, không giới hạn trần chi phí tháng.`
        }
      />

      {/* Chart Child Cost Over Time */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            Biểu đồ Chi phí nuôi con theo tuổi
            <HelpTooltip text="Biểu đồ thể hiện chi phí hàng tháng theo từng độ tuổi, bao gồm ăn uống, giáo dục, ngoại ngữ, y tế, đồ dùng, trải nghiệm và đại học." />
          </CardTitle>
          <CardDescription>Biến động chi phí hàng tháng qua các cấp học và đại học (Đã điều chỉnh lạm phát).</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={childCostData} margin={{ top: 16, right: 20, left: 0, bottom: 20 }}>
              <defs>
                <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d97706" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#d97706" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(120, 86, 52, 0.08)" />
              <XAxis dataKey="age" stroke="#6b584b" fontSize={10} label={{ value: 'Tuổi con', position: 'insideBottom', offset: -10, fontSize: 10 }} />
              <YAxis tickFormatter={(v) => formatAxisMoneyVNDMillion(v)} fontSize={11} stroke="#947e6e" />
              <Tooltip
                wrapperStyle={{ zIndex: 60, pointerEvents: 'none' }}
                formatter={(value: any) => formatTooltipMoneyVNDMillion(value as number)}
                labelFormatter={(age) => `Con ${age} tuổi`}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  border: '1px solid rgba(120, 86, 52, 0.16)',
                  borderRadius: '14px',
                  boxShadow: '0 10px 28px -6px rgba(44, 33, 25, 0.14)',
                  fontSize: '12px',
                }}
              />
              <Area type="monotone" dataKey="Chi phí tháng" stroke="#d97706" fillOpacity={1} fill="url(#colorCost)" strokeWidth={2.5} />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Child cost breakdown table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            Chi tiết phân rã chi phí nuôi con hàng năm
            <HelpTooltip text="Bảng phân rã chi tiết theo từng cấu phần: ăn uống, giáo dục, ngoại ngữ, y tế, du lịch, và lập nghiệp. Đơn vị: triệu VND/tháng." />
          </CardTitle>
          <CardDescription>
            Định mức chi tiêu hàng tháng cho từng cấu phần chi tiết (Đơn vị: triệu VND/tháng).
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-family-accent/10 text-family-textMuted font-bold bg-stone-50">
                <th className="p-2.5 sm:p-3">Tuổi</th>
                <th className="p-2.5 sm:p-3">Năm</th>
                <th className="p-2.5 sm:p-3">Ăn uống</th>
                <th className="p-2.5 sm:p-3">Học tập</th>
                <th className="p-2.5 sm:p-3">Ngoại ngữ</th>
                <th className="p-2.5 sm:p-3">Y tế</th>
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
        </CardContent>
      </Card>
    </div>
  );
};
