import React, { useEffect } from 'react';
import { useAppContext } from '../../context/AppContext';
import { runProjection } from '../../engines/projectionEngine';
import { Calendar, Eye, Lock, Unlock, RotateCcw } from 'lucide-react';

export const ObservationControls: React.FC = () => {
  const { state, updateProfile, selectedPeriodKey, setSelectedPeriodKey } = useAppContext();

  const projection = runProjection({
    profile: state.profile,
    incomeSchedule: state.incomeSchedule,
    budgetSchedule: state.budgetSchedule,
    lifeEvents: state.lifeEvents,
    assets: state.assets,
    assumptions: state.assumptions,
    investmentDeals: state.investmentDeals,
    savingsDeposits: state.savingsDeposits,
    sinkingFunds: state.sinkingFunds,
    debts: state.debts,
    projectionAdjustments: state.projectionAdjustments,
    lifeStages: state.lifeStages,
    fundTransfers: state.fundTransfers,
    expenseSchedule: state.expenseSchedule,
  });

  useEffect(() => {
    if (selectedPeriodKey) {
      const isValid = projection.monthlyRows.some(r => r.period.key === selectedPeriodKey);
      if (!isValid) {
        setSelectedPeriodKey(undefined);
      }
    }
  }, [projection.monthlyRows, selectedPeriodKey, setSelectedPeriodKey]);

  const now = new Date();
  const nowMonth = now.getMonth() + 1;
  const nowYear = now.getFullYear();
  const nowKey = `${nowYear}-${String(nowMonth).padStart(2, '0')}`;

  const currentPeriod = projection.monthlyRows.find(r => r.period.key === nowKey) || projection.monthlyRows[0];
  const activeKey = selectedPeriodKey || currentPeriod?.period.key || '';

  const startMonthOptions: { month: number; year: number; label: string; key: string }[] = [];
  for (let y = 2026; y <= 2035; y++) {
    for (let m = 1; m <= 12; m++) {
      if (y === 2026 && m < 10) continue;
      const label = `${m < 10 ? `0${m}` : m}/${y}`;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      startMonthOptions.push({ month: m, year: y, label, key });
    }
  }

  useEffect(() => {
    const currentYear = state.profile.planningStartYear;
    const currentMonth = state.profile.planningStartMonth;
    if (currentYear < 2026 || (currentYear === 2026 && currentMonth < 10)) {
      updateProfile({ ...state.profile, planningStartYear: 2026, planningStartMonth: 10 });
    }
  }, [state.profile.planningStartYear, state.profile.planningStartMonth, updateProfile, state.profile]);

  const activeStartKey = `${state.profile.planningStartYear}-${String(state.profile.planningStartMonth).padStart(2, '0')}`;
  const isLocked = Boolean(state.profile.lockedUntilPeriod && activeKey <= state.profile.lockedUntilPeriod);

  return (
    <div className="inline-flex flex-wrap items-center gap-2 bg-white/90 backdrop-blur-md p-1.5 rounded-2xl border border-family-accent/15 shadow-family-xs tabular-nums">
      {/* Planning Start Date Selector */}
      <div className="flex items-center gap-1.5 text-xs font-semibold text-family-text px-2.5 py-1 rounded-xl bg-family-bgDark/45 border border-family-accent/10">
        <Calendar className="w-3.5 h-3.5 text-family-textLight shrink-0" />
        <span className="text-family-textMuted font-medium whitespace-nowrap text-[11px]">Mốc bắt đầu:</span>
        <select
          value={activeStartKey}
          onChange={(e) => {
            const [year, month] = e.target.value.split('-').map(Number);
            updateProfile({ ...state.profile, planningStartMonth: month, planningStartYear: year });
          }}
          className="bg-transparent border-none text-family-accentDark focus:outline-none focus:ring-0 cursor-pointer font-bold p-0 text-xs"
        >
          {startMonthOptions.map((opt) => (
            <option key={opt.key} value={opt.key} className="bg-white text-family-text">
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Observation Month Selector */}
      <div className="flex items-center gap-1.5 text-xs font-semibold text-family-text px-2.5 py-1 rounded-xl bg-white border border-family-accent/15">
        <Eye className="w-3.5 h-3.5 text-family-accent shrink-0" />
        <span className="text-family-textMuted font-medium whitespace-nowrap text-[11px]">Tháng quan sát:</span>
        <select
          value={activeKey}
          onChange={(e) => { setSelectedPeriodKey(e.target.value); }}
          className="bg-transparent border-none text-family-accent focus:outline-none focus:ring-0 cursor-pointer font-bold p-0 text-xs"
        >
          {projection.monthlyRows.map((row) => (
            <option key={row.period.key} value={row.period.key} className="bg-white text-family-text">
              {row.period.month < 10 ? `0${row.period.month}` : row.period.month}/{row.period.year}
            </option>
          ))}
        </select>

        {/* Lock/Unlock Button */}
        {isLocked ? (
          <button
            type="button"
            onClick={() => updateProfile({ ...state.profile, lockedUntilPeriod: undefined })}
            className="ml-1 px-2 py-0.5 text-[10px] font-bold text-amber-800 bg-amber-100/90 border border-amber-200 rounded-lg flex items-center gap-1 hover:bg-amber-200 transition-colors whitespace-nowrap cursor-pointer"
            title="Sổ đang chốt. Nhấn để mở khóa."
          >
            <Lock className="w-3 h-3" /> Đã chốt sổ
          </button>
        ) : (
          <button
            type="button"
            onClick={() => updateProfile({ ...state.profile, lockedUntilPeriod: activeKey })}
            className="ml-1 px-2 py-0.5 text-[10px] font-bold text-family-textMuted bg-family-bgDark/60 border border-family-accent/15 rounded-lg flex items-center gap-1 hover:bg-family-bgDeep/80 hover:text-family-text transition-colors whitespace-nowrap cursor-pointer"
            title="Nhấn để chốt sổ tháng này (Khóa không cho chỉnh sửa quá khứ)"
          >
            <Unlock className="w-3 h-3" /> Chốt sổ
          </button>
        )}

        {activeKey !== currentPeriod?.period.key && (
          <button
            type="button"
            onClick={() => { setSelectedPeriodKey(undefined); }}
            className="ml-0.5 px-2 py-0.5 text-[10px] font-bold text-white bg-family-accent rounded-lg hover:bg-family-accentDark transition-colors whitespace-nowrap flex items-center gap-1 cursor-pointer shadow-2xs"
            title="Trở về hiện tại"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Về hiện tại
          </button>
        )}
      </div>
    </div>
  );
};
