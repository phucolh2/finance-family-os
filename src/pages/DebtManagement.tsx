import React, { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Scale, ShieldCheck, AlertTriangle, Wallet, TrendingDown, CalendarCheck, Lightbulb, ArrowRightLeft, Heart, Target, Percent } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { formatKpiMoneyVNDMillion, formatMoneyVNDMillion } from '../utils/format';
import { DebtLiabilityModule } from '../components/portfolio/DebtLiabilityModule';
import { calculatePMT, safeNumber } from '../utils/math';
import { HelpTooltip } from '../components/ui/HelpTooltip';
import { ObservationControls } from '../components/ui/ObservationControls';
import { PageHeader } from '../components/ui/PageHeader';
import { runProjection } from '../engines/projectionEngine';
import { Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ComposedChart, Legend } from 'recharts';

export const DebtManagement: React.FC = () => {
    const { state, selectedPeriodKey } = useAppContext();

    const projection = useMemo(() => runProjection({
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
    }), [
        state.profile, state.incomeSchedule, state.budgetSchedule, state.lifeEvents,
        state.assets, state.assumptions, state.investmentDeals, state.savingsDeposits,
        state.sinkingFunds, state.debts, state.projectionAdjustments, state.lifeStages,
        state.fundTransfers,
    ]);

    const hasData = projection.monthlyRows.length > 0;
    const now = new Date();
    const nowMonth = now.getMonth() + 1;
    const nowYear = now.getFullYear();
    const nowKey = `${nowYear}-${String(nowMonth).padStart(2, '0')}`;
    const currentPeriod = hasData ? (projection.monthlyRows.find(r => r.period.key === nowKey) || projection.monthlyRows[0]) : null;
    const activeRow = (hasData && selectedPeriodKey) ? (projection.monthlyRows.find(r => r.period.key === selectedPeriodKey) || currentPeriod) : currentPeriod;

    const activeDebts = (state.debts || []).filter(d => d.status === 'active');
    
    // KPIs Calculations
    const totalOriginalPrincipal = activeDebts.reduce((sum, d) => sum + safeNumber(d.principal, 0), 0);
    const totalDebtRemaining = safeNumber(activeRow?._totalDebtPrincipalRemaining, 0);
    const totalDebtMonthlyPayment = activeDebts.reduce((sum, d) => sum + calculatePMT(d.principal, d.interestRateAnnual, d.termMonths), 0);
    
    // 28/36 Rule Calculations
    let monthlyIncome = activeRow ? safeNumber(activeRow.incomeMonthly, 0) : 0;
    
    // Fallback: Tìm thu nhập gần nhất nếu tháng hiện tại = 0 (theo yêu cầu user)
    if (monthlyIncome === 0 && hasData && activeRow) {
        const activeIndex = projection.monthlyRows.findIndex(r => r.period.key === activeRow.period.key);
        // Tìm ngược về quá khứ
        for (let i = activeIndex - 1; i >= 0; i--) {
            if (projection.monthlyRows[i].incomeMonthly > 0) {
                monthlyIncome = projection.monthlyRows[i].incomeMonthly;
                break;
            }
        }
        // Nếu vẫn 0, tìm tiến về tương lai
        if (monthlyIncome === 0) {
             for (let i = activeIndex + 1; i < projection.monthlyRows.length; i++) {
                if (projection.monthlyRows[i].incomeMonthly > 0) {
                    monthlyIncome = projection.monthlyRows[i].incomeMonthly;
                    break;
                }
            }
        }
    }

    const housingMonthlyPayment = activeDebts.filter(d => d.type === 'mortgage').reduce((sum, d) => sum + calculatePMT(d.principal, d.interestRateAnnual, d.termMonths), 0);
    const housingDTI = monthlyIncome > 0 ? (housingMonthlyPayment / monthlyIncome) * 100 : 0;
    const totalDTI = monthlyIncome > 0 ? (totalDebtMonthlyPayment / monthlyIncome) * 100 : 0;
    
    // Debt Progress
    const debtPaidAmount = Math.max(0, totalOriginalPrincipal - totalDebtRemaining);
    const debtProgressPercent = totalOriginalPrincipal > 0 ? (debtPaidAmount / totalOriginalPrincipal) * 100 : 0;

    // Interest Rate Arbitrage
    const maxDebtRate = activeDebts.length > 0 ? Math.max(...activeDebts.map(d => d.interestRateAnnual)) : 0;
    
    // Lấy lãi suất tiết kiệm max từ tất cả các kỳ tiết kiệm của SinkingFunds active
    const activeSinkingFunds = (state.sinkingFunds || []).filter(f => f.status === 'active');
    const allSavingsRates: number[] = [];
    activeSinkingFunds.forEach(fund => {
      // Lãi suất mặc định của quỹ
      if (fund.interestRateAnnual > 0) allSavingsRates.push(fund.interestRateAnnual);
      // Lãi suất từng kỳ tiết kiệm (periodConfigs)
      if (fund.periodConfigs) {
        Object.values(fund.periodConfigs).forEach(pc => {
          if (pc.interestRateAnnual && pc.interestRateAnnual > 0) allSavingsRates.push(pc.interestRateAnnual);
        });
      }
    });
    // Fallback: nếu không có SinkingFund nào → dùng savingsDeposits active → assumptions
    if (allSavingsRates.length === 0) {
      const activeSavings = (state.savingsDeposits || []).filter(s => s.status === 'active');
      activeSavings.forEach(s => { if (s.interestRateAnnual > 0) allSavingsRates.push(s.interestRateAnnual); });
    }
    const maxSavingsRate = allSavingsRates.length > 0 ? Math.max(...allSavingsRates) : (state.assumptions?.savingsInterestRateAnnual || 5.5);
    const rateDiff = maxDebtRate - maxSavingsRate;

    // const debtReserveBalance = (activeRow?.debtReserveBalance || 0) + (activeRow?._activeSinkingFundsDebtReserve || 0);

    const debtFreeDate = useMemo(() => {
        if (activeDebts.length === 0) return null;
        let latestEndMonth = 0;
        let latestEndYear = 0;
        activeDebts.forEach(d => {
            const endTotalMonths = (d.startYear * 12 + d.startMonth) + d.termMonths;
            const endYear = Math.floor((endTotalMonths - 1) / 12);
            const endMonth = ((endTotalMonths - 1) % 12) + 1;
            if (endYear > latestEndYear || (endYear === latestEndYear && endMonth > latestEndMonth)) {
                latestEndYear = endYear;
                latestEndMonth = endMonth;
            }
        });
        return { month: latestEndMonth, year: latestEndYear };
    }, [activeDebts]);

    const chartData = useMemo(() => {
        return projection.monthlyRows.map(row => ({
            key: row.period.key,
            label: `T${row.period.month}/${row.period.year}`,
            debtRemaining: safeNumber(row._totalDebtPrincipalRemaining, 0),
        }));
    }, [projection.monthlyRows]);

    const getHeroCardProps = () => {
        if (activeDebts.length === 0) {
            return {
                bg: 'bg-gradient-to-r from-emerald-50/90 to-teal-50/70 border-emerald-200/80',
                icon: <Heart className="w-10 h-10 text-emerald-600 mb-3" />,
                title: 'Tuyệt vời! Gia đình bạn không có khoản nợ nào — Tự do tài chính hoàn toàn.',
                subtitle: 'Hãy duy trì thói quen chi tiêu lành mạnh và tiếp tục tích lũy tài sản.',
                textColor: 'text-emerald-800'
            };
        }
        if (totalDTI < 30) {
            return {
                bg: 'bg-gradient-to-r from-emerald-50/90 to-green-50/70 border-emerald-200/80',
                icon: <ShieldCheck className="w-10 h-10 text-emerald-600 mb-3" />,
                title: 'Gia đình bạn đang kiểm soát tốt các khoản nợ.',
                subtitle: `Tỷ lệ nợ/thu nhập (DTI) ở mức an toàn: ${totalDTI.toFixed(1)}%.`,
                textColor: 'text-emerald-800'
            };
        }
        if (totalDTI <= 50) {
            return {
                bg: 'bg-gradient-to-r from-amber-50/90 to-orange-50/70 border-amber-200/80',
                icon: <AlertTriangle className="w-10 h-10 text-amber-600 mb-3" />,
                title: 'Có khoản nợ cần lưu ý — Tỷ lệ nợ/thu nhập đang ở mức trung bình.',
                subtitle: `DTI hiện tại là ${totalDTI.toFixed(1)}%. Hãy cẩn trọng trước khi nhận thêm nợ mới.`,
                textColor: 'text-amber-800'
            };
        }
        return {
            bg: 'bg-gradient-to-r from-red-50/90 to-rose-50/70 border-red-200/80',
            icon: <AlertTriangle className="w-10 h-10 text-red-600 mb-3" />,
            title: 'Cảnh báo — Nghĩa vụ nợ vượt ngưỡng an toàn.',
            subtitle: `DTI hiện tại lên tới ${totalDTI.toFixed(1)}%. Cần ưu tiên giảm nợ và cắt giảm chi tiêu ngay lập tức.`,
            textColor: 'text-red-800'
        };
    };

    const heroProps = getHeroCardProps();

    return (
        <div className="space-y-6 tabular-nums">
            {/* Header */}
            <PageHeader
                icon={<Scale className="w-5 h-5 text-rose-600" />}
                title="Quản lý Công Nợ Gia đình"
                helpText="Quản lý toàn diện các khoản vay, đánh giá sức khỏe nợ và lập kế hoạch tất toán hiệu quả."
                subtitle="Kiểm soát nghĩa vụ — Bảo vệ dòng tiền — An tâm tài chính"
                actions={<ObservationControls />}
            />

            {/* Layer 1: Sức khỏe Tổng quan & KPIs */}
            <Card className={`border ${heroProps.bg}`}>
                <CardContent className="pt-4 pb-2 flex flex-col items-center text-center">
                    {heroProps.icon}
                    <h2 className={`text-lg sm:text-xl font-bold mb-1.5 ${heroProps.textColor}`}>{heroProps.title}</h2>
                    <p className="text-xs sm:text-sm text-family-textMuted">{heroProps.subtitle}</p>
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 stagger-grid">
                <Card isKpi className="border-l-red-500 bg-white/90 border-family-accent/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-sans uppercase tracking-wider text-family-textMuted flex items-center gap-2">
                            <Wallet className="w-4 h-4 text-red-500" />
                            Dư Nợ Còn Lại
                            <HelpTooltip text="Tổng số tiền gốc còn lại cần phải thanh toán cho tất cả các khoản vay tính đến tháng quan sát." />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-extrabold text-red-600">
                            {formatKpiMoneyVNDMillion(totalDebtRemaining)}
                        </div>
                    </CardContent>
                </Card>

                <Card isKpi className="border-l-orange-500 bg-white/90 border-family-accent/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-sans uppercase tracking-wider text-family-textMuted flex items-center gap-2">
                            <TrendingDown className="w-4 h-4 text-orange-500" />
                            Trả Hàng Tháng
                            <HelpTooltip text="Công thức PMT = [P × r × (1 + r)^n] / [(1 + r)^n - 1]. P: Gốc, r: Lãi/tháng, n: Số tháng vay." />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-extrabold text-orange-600">
                            {formatKpiMoneyVNDMillion(totalDebtMonthlyPayment)}
                        </div>
                    </CardContent>
                </Card>

                <Card isKpi className="border-l-blue-500 bg-white/90 border-family-accent/10">
                    <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-sans uppercase tracking-wider text-family-textMuted flex items-center gap-2">
                            <Scale className="w-4 h-4 text-blue-500" />
                            Tỷ lệ Nợ/Thu nhập
                            <HelpTooltip text="Công thức DTI = (Trả Hàng Tháng / Tổng Thu Nhập) × 100%. Lấy thu nhập gần nhất so với Tháng quan sát." />
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className={`text-2xl font-extrabold ${totalDTI < 36 ? 'text-emerald-600' : totalDTI <= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                            {totalDTI.toFixed(1)}%
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Layer 2: Phân tích Chuyên sâu (Chỉ số chuẩn & Tiến độ) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* 28/36 Rule Metrics */}
                    <Card className="bg-family-bgDeep border-family-accent/10">
                        <CardHeader>
                            <CardTitle className="text-base text-family-text flex items-center gap-2">
                                <Target className="w-5 h-5 text-blue-400" />
                                Chỉ số An toàn Thế giới (Quy tắc 28/36)
                                <HelpTooltip text="Tiêu chuẩn quản lý nợ kinh điển: Nợ nhà ở ≤ 28% và Tổng nợ ≤ 36% thu nhập hàng tháng." />
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            <div className="space-y-2">
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-family-textMuted">Nợ Nhà ở (Front-end Ratio)</span>
                                    <span className={`font-bold ${housingDTI <= 28 ? 'text-emerald-400' : 'text-red-400'}`}>{housingDTI.toFixed(1)}% / 28%</span>
                                </div>
                                <div className="w-full bg-gray-700 h-2.5 rounded-full overflow-hidden">
                                    <div 
                                        className={`h-2.5 rounded-full transition-all duration-700 ease-out ${housingDTI <= 28 ? 'bg-emerald-500' : 'bg-red-500'}`} 
                                        style={{ width: `${Math.min(housingDTI, 100)}%` }}
                                    ></div>
                                </div>
                                {housingDTI > 28 && <p className="text-xs text-red-400/80 mt-1">Nghĩa vụ trả nợ nhà đang quá cao so với chuẩn an toàn.</p>}
                            </div>

                            <div className="space-y-2">
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-family-textMuted">Tổng Nợ (Back-end Ratio)</span>
                                    <span className={`font-bold ${totalDTI <= 36 ? 'text-emerald-400' : totalDTI <= 50 ? 'text-yellow-400' : 'text-red-400'}`}>{totalDTI.toFixed(1)}% / 36%</span>
                                </div>
                                <div className="w-full bg-gray-700 h-2.5 rounded-full overflow-hidden">
                                    <div 
                                        className={`h-2.5 rounded-full transition-all duration-700 ease-out ${totalDTI <= 36 ? 'bg-emerald-500' : totalDTI <= 50 ? 'bg-yellow-500' : 'bg-red-500'}`} 
                                        style={{ width: `${Math.min(totalDTI, 100)}%` }}
                                    ></div>
                                </div>
                                {totalDTI > 36 && <p className="text-xs text-red-400/80 mt-1">Tổng nghĩa vụ nợ đã vượt ngưỡng tiêu chuẩn, dòng tiền gia đình đang gặp rủi ro.</p>}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Debt Progress & Interest Alert */}
                    <div className="space-y-4">
                        <Card className="bg-family-bgDeep border-family-accent/10">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base text-family-text flex items-center gap-2">
                                    <Percent className="w-5 h-5 text-emerald-400" />
                                    Tiến độ Trả Nợ Tổng thể
                                    <HelpTooltip text="Phần trăm dư nợ gốc gia đình đã thanh toán được tính đến thời điểm hiện tại." />
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-end justify-between mb-2">
                                    <div className="text-3xl font-bold text-emerald-400">{debtProgressPercent.toFixed(1)}%</div>
                                    <div className="text-sm text-family-textMuted text-right">
                                        Đã trả: {formatMoneyVNDMillion(debtPaidAmount)}<br/>
                                        / Tổng gốc: {formatMoneyVNDMillion(totalOriginalPrincipal)}
                                    </div>
                                </div>
                                <div className="w-full bg-gray-700 h-3 rounded-full overflow-hidden">
                                    <div className="h-3 rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-700 ease-out" style={{ width: `${debtProgressPercent}%` }}></div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Interest Rate Arbitrage Warning */}
                        <Card className={`border ${rateDiff > 2 ? 'border-red-500/50 bg-red-500/5' : 'border-family-accent/10 bg-family-bgDeep'}`}>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base text-family-text flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <ArrowRightLeft className={`w-5 h-5 ${rateDiff > 2 ? 'text-red-400' : 'text-blue-400'}`} />
                                        Cảnh báo Chênh lệch Lãi suất
                                    </div>
                                    <HelpTooltip text="So sánh lãi suất vay cao nhất và lãi suất gửi tiết kiệm cao nhất (hoặc lạm phát). Chênh lệch > 2% là rủi ro 'bẫy chuột'." />
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center justify-between mt-2">
                                    <div className="text-center">
                                        <div className="text-xs text-family-textMuted uppercase mb-1">Lãi tiết kiệm (Max)</div>
                                        <div className="text-lg font-bold text-emerald-400">{maxSavingsRate.toFixed(1)}%</div>
                                    </div>
                                    <div className="flex-1 flex flex-col items-center px-4">
                                        <div className="w-full h-1 bg-gray-700 rounded-full relative">
                                            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-family-bgDark border border-gray-600 flex items-center justify-center text-xs text-gray-400">vs</div>
                                        </div>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-xs text-family-textMuted uppercase mb-1">Lãi nợ vay (Max)</div>
                                        <div className="text-lg font-bold text-red-400">{maxDebtRate.toFixed(1)}%</div>
                                    </div>
                                </div>
                                {rateDiff > 2 && (
                                    <div className="mt-4 p-2 bg-red-500/10 rounded text-sm text-red-400 flex gap-2">
                                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                        <span>Lãi vay đang cao hơn tiền gửi <strong>{rateDiff.toFixed(1)}%</strong>. Hãy cân nhắc rút tiết kiệm để tất toán nợ khẩn cấp!</span>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </div>

            {/* Layer 3: Biểu đồ & Lời khuyên */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2">
                        <Card className="bg-family-bgDark border-family-accent/10 h-full">
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2 text-family-text">
                                    📊 Hành trình Thoát Nợ (Debt-Free Horizon)
                                    <HelpTooltip text="Biểu đồ minh họa sự suy giảm của dư nợ theo thời gian và sự gia tăng của quỹ dự phòng nợ. Điểm giao cắt là lúc bạn có thể tất toán toàn bộ." />
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="h-[250px] w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                            <defs>
                                                <linearGradient id="colorDebt" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3}/>
                                                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" stroke="#374151" vertical={false} />
                                            <XAxis dataKey="label" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                                            <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${(value / 1000000).toFixed(0)}M`} />
                                            <Tooltip
                                                contentStyle={{ backgroundColor: '#1f2937', borderColor: '#374151', color: '#f3f4f6' }}
                                                formatter={(value: any) => formatMoneyVNDMillion(Number(value))}
                                            />
                                            <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                                            <Area type="monotone" dataKey="debtRemaining" name="Dư nợ còn lại" stroke="#ef4444" fillOpacity={1} fill="url(#colorDebt)" />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                </div>
                                {debtFreeDate && (
                                    <div className="mt-4 p-3 bg-family-bgDeep rounded-lg border border-family-accent/10 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <CalendarCheck className="w-5 h-5 text-emerald-400" />
                                            <span className="text-family-text font-medium">Dự kiến Thoát Nợ:</span>
                                        </div>
                                        <span className="text-lg font-bold text-emerald-400">
                                            Tháng {debtFreeDate.month}/{debtFreeDate.year}
                                        </span>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>

                    <div>
                        <Card className="bg-family-bgDark border-family-accent/10 h-full">
                            <CardHeader>
                                <CardTitle className="text-family-text flex items-center gap-2">
                                    <Lightbulb className="w-5 h-5 text-yellow-400" />
                                    💡 Chiến lược Tài chính
                                    <HelpTooltip text="Lời khuyên dựa trên tình trạng nợ và dòng tiền thực tế." />
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {totalDTI > 36 && (
                                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                                        <h4 className="font-medium text-red-400 mb-1 flex items-center gap-2">
                                            <AlertTriangle className="w-4 h-4" /> Báo động Dòng tiền
                                        </h4>
                                        <p className="text-sm text-family-textMuted">Tỷ lệ nợ/thu nhập vượt ngưỡng 36%. Cắt giảm chi tiêu không thiết yếu ngay và không nhận thêm nợ.</p>
                                    </div>
                                )}
                                {activeDebts.length > 1 && (
                                    <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                                        <h4 className="font-medium text-blue-400 mb-1 flex items-center gap-2">
                                            <TrendingDown className="w-4 h-4" /> Phá Băng (Avalanche)
                                        </h4>
                                        <p className="text-sm text-family-textMuted">Bạn có {activeDebts.length} khoản vay. Hãy tập trung dồn tiền tất toán khoản nợ có lãi suất {maxDebtRate}% trước để tối ưu tiền lãi.</p>
                                    </div>
                                )}
                                <div className="p-3 bg-family-bgDeep border border-family-accent/10 rounded-lg">
                                    <h4 className="font-medium text-family-text mb-1 flex items-center gap-2">
                                        <Wallet className="w-4 h-4 text-amber-400" /> Thanh khoản là vua
                                    </h4>
                                    <p className="text-sm text-family-textMuted">Hãy duy trì ít nhất 3 tháng chi tiêu trong quỹ Khẩn cấp trước khi dồn toàn lực trả nợ để tránh phải vay lại.</p>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </div>

            {/* Layer 4: Bảng Quản trị Thực thi (Full Width) */}
            <div className="mt-8">
                <DebtLiabilityModule />
            </div>
        </div>
    );
};
