import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ShieldCheck, PiggyBank, Sparkles } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { formatKpiMoneyVNDMillion } from '../utils/format';
import { SinkingFundModule_Savings } from '../components/savings/SinkingFundModule_Savings';
import { ObservationControls } from '../components/ui/ObservationControls';
import { PageHeader } from '../components/ui/PageHeader';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { runProjection } from '../engines/projectionEngine';

export const Savings: React.FC = () => {
  const { state, selectedPeriodKey } = useAppContext();

  const projection = React.useMemo(() => runProjection({
    profile: state.profile,
    incomeSchedule: state.incomeSchedule,
    budgetSchedule: state.budgetSchedule,
    expenseSchedule: state.expenseSchedule,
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
  }), [
    state.profile, state.incomeSchedule, state.budgetSchedule, state.expenseSchedule,
    state.lifeEvents, state.assets, state.assumptions, state.investmentDeals,
    state.savingsDeposits, state.sinkingFunds, state.debts, state.projectionAdjustments,
    state.lifeStages, state.fundTransfers,
  ]);

  const hasData = projection.monthlyRows.length > 0;

  const now = new Date();
  const nowMonth = now.getMonth() + 1;
  const nowYear = now.getFullYear();
  const nowKey = `${nowYear}-${String(nowMonth).padStart(2, '0')}`;

  const currentPeriod = hasData
    ? (projection.monthlyRows.find(r => r.period.key === nowKey) || projection.monthlyRows[0])
    : null;

  const activeRow = (hasData && selectedPeriodKey)
    ? (projection.monthlyRows.find(r => r.period.key === selectedPeriodKey) || currentPeriod)
    : currentPeriod;

  const savingBalance = activeRow?.savingBalance || 0;
  const activeSavingsFundsCount = state.sinkingFunds?.filter(f => f.status === 'active' && f.fundType === 'savings').length || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<PiggyBank className="w-5 h-5 text-emerald-600" />}
        title="Tiết kiệm"
        helpText="Quản lý chi tiết các khoản tiết kiệm, bảo vệ thanh khoản và an toàn tài chính cho gia đình."
        subtitle="Quản trị tài sản an toàn, tích lũy sinh lời ổn định cho các cột mốc lớn của tổ ấm."
        actions={<ObservationControls />}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums stagger-grid">
        <Card isKpi className="border-l-emerald-500 bg-gradient-to-br from-emerald-50/75 to-white/90 border-emerald-200/60">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-xs font-sans uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> Số dư Quỹ Tiết Kiệm
              <HelpTooltip text="Phần tiền tiết kiệm lũy kế từ phân bổ ngân sách hàng tháng chưa đưa vào sổ/quỹ mục tiêu cụ thể." />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-700">
              {formatKpiMoneyVNDMillion(savingBalance)}
            </div>
            <p className="text-xs text-family-textMuted mt-1">Lũy kế có sẵn để mở sổ hoặc quỹ tích lũy</p>
          </CardContent>
        </Card>

        <Card isKpi className="border-l-teal-500 bg-gradient-to-br from-teal-50/55 to-white/90 border-teal-200/50">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-xs font-sans uppercase tracking-wider text-teal-800 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-600" /> Sổ & Quỹ Tích Lũy Đang Mở
              <HelpTooltip text="Tổng số quỹ tiết kiệm mục tiêu đang hoạt động và hưởng lãi suất định kỳ." />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-family-text">
              {activeSavingsFundsCount}
            </div>
            <p className="text-xs text-teal-700 font-medium mt-1">Quỹ tích lũy đang sinh lời</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6 mt-4">
        <SinkingFundModule_Savings
          filterFundType="savings"
          filterSources={['saving']}
          title="Tích luỹ Dài hạn & Mục tiêu"
          description="Lên kế hoạch và theo dõi các mục tiêu tài chính lớn (mua nhà, mua xe, hưu trí, học vấn con cái)."
          emptyStateTitle="Chưa có quỹ tích luỹ nào"
          emptyStateDescription="Bắt đầu tạo quỹ tích luỹ để hiện thực hoá các mục tiêu tài chính trong tương lai."
          variant="savings"
        />
      </div>
    </div>
  );
};
