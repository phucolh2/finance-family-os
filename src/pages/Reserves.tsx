import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { ShieldCheck, Crosshair } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { formatKpiMoneyVNDMillion } from '../utils/format';
import { SinkingFundModule_Reserves } from '../components/reserves/SinkingFundModule_Reserves';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { ObservationControls } from '../components/ui/ObservationControls';
import { runProjection } from '../engines/projectionEngine';

export const Reserves: React.FC = () => {
  const { state, selectedPeriodKey } = useAppContext();
  
  const projection = runProjection({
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
  });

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
  
  // Tổng các quỹ dự phòng (sinking funds)
  const sinkingFundsTotal = activeRow?.debtReserveBalance || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="w-full">
          <h2 className="text-3xl font-serif font-bold text-family-text flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-amber-400" />
            Quỹ Dự phòng
            <HelpTooltip text="Quản lý các Quỹ mục tiêu (Sinking Funds) để chuẩn bị tài chính cho các sự kiện cụ thể (trả nợ, mua nhà, y tế...)." />
          </h2>
          <p className="text-sm text-family-textMuted mt-1">
            Gom tiền định kỳ từ ngân sách để chuẩn bị cho các mục tiêu tài chính cụ thể.
          </p>
        </div>
        <ObservationControls />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border border-amber-500/20 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-400 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Số dư Dự phòng
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-400">{formatKpiMoneyVNDMillion(sinkingFundsTotal)}</div>
            <p className="text-xs text-family-textMuted mt-1">Lũy kế từ phân bổ ngân sách, chờ tạo quỹ dự phòng</p>
          </CardContent>
        </Card>

        <Card className="border border-amber-500/20 bg-family-bgDeep">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-400 flex items-center gap-2">
              <Crosshair className="w-4 h-4" /> Số lượng Quỹ mục tiêu
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-family-text">
              {state.sinkingFunds?.filter(f => f.status === 'active' && f.fundType === 'debt_prep').length || 0}
            </div>
            <p className="text-xs text-amber-500 mt-1">Quỹ đang hoạt động</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-6 mt-6">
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
