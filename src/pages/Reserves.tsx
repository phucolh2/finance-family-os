import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ShieldCheck, Crosshair } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { formatKpiMoneyVNDMillion } from '../utils/format';
import { SinkingFundModule_Reserves } from '../components/reserves/SinkingFundModule_Reserves';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { ObservationControls } from '../components/ui/ObservationControls';
import { PageHeader } from '../components/ui/PageHeader';
import { runProjection } from '../engines/projectionEngine';

export const Reserves: React.FC = () => {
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

  const sinkingFundsTotal = activeRow?.debtReserveBalance || 0;
  const activeReservesCount = state.sinkingFunds?.filter(f => f.status === 'active' && f.fundType === 'debt_prep').length || 0;

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<ShieldCheck className="w-5 h-5 text-amber-600" />}
        title="Quỹ Dự phòng"
        helpText="Quản lý các Quỹ mục tiêu (Sinking Funds) để chuẩn bị tài chính cho các sự kiện cụ thể (trả nợ, mua nhà, y tế...)."
        subtitle="Gom tiền định kỳ từ ngân sách để chuẩn bị lá chắn an toàn cho các mục tiêu phòng thủ gia đình."
        actions={<ObservationControls />}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 tabular-nums stagger-grid">
        <Card isKpi className="border-l-amber-500 bg-gradient-to-br from-amber-50/80 to-white/90 border-amber-200/60">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-xs font-sans uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-600" /> Số dư Dự phòng
              <HelpTooltip text="Số tiền dự phòng lũy kế còn đang chờ phân bổ vào các quỹ dự phòng chuyên biệt." />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-amber-700">
              {formatKpiMoneyVNDMillion(sinkingFundsTotal)}
            </div>
            <p className="text-xs text-family-textMuted mt-1">Lũy kế từ phân bổ ngân sách, chờ tạo quỹ dự phòng</p>
          </CardContent>
        </Card>

        <Card isKpi className="border-l-rose-400 bg-gradient-to-br from-orange-50/55 to-white/90 border-amber-200/50">
          <CardHeader className="pb-1.5">
            <CardTitle className="text-xs font-sans uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
              <Crosshair className="w-4 h-4 text-amber-600" /> Số lượng Quỹ mục tiêu
              <HelpTooltip text="Số quỹ dự phòng chuyên biệt (y tế, khẩn cấp, trả nợ...) đang hoạt động." />
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold text-family-text">
              {activeReservesCount}
            </div>
            <p className="text-xs text-amber-700 font-medium mt-1">Quỹ đang hoạt động</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6 mt-4">
        <SinkingFundModule_Reserves
          title="Kho Dự phòng (Dạng Quỹ)"
          filterFundType="debt_prep"
          filterSources={['debt_reserve']}
          description="Lên kế hoạch và theo dõi các khoản dự phòng cần gom đủ."
          emptyStateTitle="Chưa có quỹ dự phòng dạng tiết kiệm/đầu tư nào"
          emptyStateDescription="Thêm quỹ dự phòng để theo dõi các khoản bảo vệ gia đình lâu dài."
          variant="reserves"
        />
      </div>
    </div>
  );
};
