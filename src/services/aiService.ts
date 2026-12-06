import { GoogleGenerativeAI } from '@google/generative-ai';
import type { AppState } from '../types/finance';
import { runProjection } from '../engines/projectionEngine';
import { calculateFire } from '../engines/fireEngine';
import { simulateSinkingFund } from '../engines/sinkingFundEngine';
import { buildBudgetCategoryLookup, resolveBudgetCategoryInfo } from '../utils/categoryLabel';
import { formatTableMoneyVNDMillion } from '../utils/format';

// Helper format tiền tệ tiếng Việt (đồng nhất đơn vị triệu / tỷ toàn hệ thống)
export function formatTableMoneyVNDMillionOffline(amount: number): string {
  return formatTableMoneyVNDMillion(amount);
}

const resolveObservationPeriod = (
  state: AppState,
  selectedPeriodKey?: string
): { targetYear: number; targetMonth: number; activePeriodKey: string } => {
  if (selectedPeriodKey) {
    const match = selectedPeriodKey.match(/^(\d{4})-(\d{1,2})$/);
    if (match) {
      const y = parseInt(match[1], 10);
      const m = parseInt(match[2], 10);
      if (Number.isFinite(y) && Number.isFinite(m) && m >= 1 && m <= 12) {
        return {
          targetYear: y,
          targetMonth: m,
          activePeriodKey: `${y}-${String(m).padStart(2, '0')}`,
        };
      }
    }
  }

  const db = state.resolvedMonthlyDb || [];
  const now = new Date();
  const nowVal = now.getFullYear() * 12 + (now.getMonth() + 1);
  if (db.length > 0) {
    const exact = db.find((d) => d.year * 12 + d.month === nowVal);
    if (exact) {
      return {
        targetYear: exact.year,
        targetMonth: exact.month,
        activePeriodKey: exact.periodKey,
      };
    }
    const first = db[0];
    if (nowVal < first.year * 12 + first.month) {
      return {
        targetYear: first.year,
        targetMonth: first.month,
        activePeriodKey: first.periodKey,
      };
    }
    // Fallback to latest record not beyond current calendar month, or first record (never jump to 2060)
    const pastOrPresent = db.filter((d) => d.year * 12 + d.month <= nowVal);
    const chosen = pastOrPresent.length > 0 ? pastOrPresent[pastOrPresent.length - 1] : first;
    return {
      targetYear: chosen.year,
      targetMonth: chosen.month,
      activePeriodKey: chosen.periodKey,
    };
  }

  const startYear = state.profile?.planningStartYear || now.getFullYear();
  const startMonth = state.profile?.planningStartMonth || now.getMonth() + 1;
  return {
    targetYear: startYear,
    targetMonth: startMonth,
    activePeriodKey: `${startYear}-${String(startMonth).padStart(2, '0')}`,
  };
};

// Hàm dịch toàn bộ dữ liệu AppContext thành Markdown Prompt chuẩn xác theo Tháng quan sát cho AI
export const buildSystemContext = (
  state: AppState,
  useWebSearch: boolean = false,
  selectedPeriodKey?: string
): string => {
  const {
    profile,
    budgetSchedule = [],
    lifeEvents = [],
    investmentDeals = [],
    assumptions,
    savingsDeposits = [],
    sinkingFunds = [],
    debts = [],
    resolvedMonthlyDb = [],
  } = state;

  const { targetYear, targetMonth, activePeriodKey } = resolveObservationPeriod(
    state,
    selectedPeriodKey
  );

  // Chạy chính engine Projection để khớp 100% số liệu hiển thị trên Dashboard & Báo Cáo Hàng Tháng
  const projection = runProjection({
    profile,
    incomeSchedule: state.incomeSchedule,
    budgetSchedule,
    lifeEvents,
    assets: state.assets,
    assumptions,
    investmentDeals,
    savingsDeposits,
    sinkingFunds,
    fundTransfers: state.fundTransfers,
    debts,
    expenseSchedule: state.expenseSchedule,
    lifeStages: state.lifeStages,
    projectionAdjustments: state.projectionAdjustments,
    observationPeriodKey: activePeriodKey,
  });

  const rows = projection.monthlyRows;
  let activeProjIdx = rows.findIndex((r) => r.period.key === activePeriodKey);
  if (activeProjIdx === -1) activeProjIdx = 0;
  const projRow = rows[activeProjIdx] || null;

  const currDb =
    state.resolvedMonthlyDbMap?.[activePeriodKey] ??
    resolvedMonthlyDb.find((d) => d.periodKey === activePeriodKey);

  // Số liệu cốt lõi tại kỳ đang quan sát (khớp 1-1 với MonthlyReport.tsx)
  const totalIncome = currDb?.income ?? projRow?.incomeMonthly ?? 0;
  const totalActualExpense = currDb?.totalActualExpenseMonthly ?? projRow?.expensesMonthly ?? 0;
  const totalInvested = currDb?.investmentFlow?.contribution ?? projRow?.investmentMonthly ?? 0;
  const totalSaved = projRow?.savingMonthly ?? 0;
  const debtPaid = projRow?.debtPaymentMonthly ?? 0;
  const liquidityMonthly = projRow?.liquidityMonthly ?? 0;
  const cashflowSurplus = totalIncome - totalActualExpense - debtPaid;
  const savingsRate =
    totalIncome > 0
      ? Math.min(
          100,
          Math.max(
            0,
            ((totalSaved + totalInvested + Math.max(0, cashflowSurplus - totalSaved - totalInvested)) /
              totalIncome) *
              100
          )
        )
      : 0;
  const netWorth = projRow?.nominalNetWorth ?? 0;

  const budgetExpenseTarget = currDb?.budgetAmounts?.expense ?? 0;
  const budgetInvestTarget = currDb?.budgetAmounts?.investment ?? 0;
  const budgetSavingTarget = currDb?.budgetAmounts?.saving ?? 0;
  const budgetReserveTarget = currDb?.budgetAmounts?.debt_reserve ?? 0;

  // Chi tiết từng khoản chi tiêu thực tế trong kỳ quan sát (giải mã tên tiếng Việt)
  const lookup = buildBudgetCategoryLookup(budgetSchedule, targetMonth, targetYear);
  const categoryBreakdown = currDb?.actualExpenseCategories
    ? Object.entries(currDb.actualExpenseCategories)
        .map(([rawKey, amount]) => {
          const resolved = resolveBudgetCategoryInfo(
            rawKey,
            budgetSchedule,
            targetMonth,
            targetYear,
            lookup
          );
          const budgetAmt = currDb.budgetAmountsByCategory?.[rawKey];
          return {
            name: resolved.name,
            groupName: resolved.groupName,
            amount: Number(amount),
            budgetAmount: budgetAmt !== undefined ? Number(budgetAmt) : undefined,
          };
        })
        .filter((item) => item.amount > 0)
        .sort((a, b) => b.amount - a.amount)
    : [];

  const categoryBreakdownText =
    categoryBreakdown.length > 0
      ? categoryBreakdown
          .slice(0, 12)
          .map(
            (c) =>
              `- ${c.name} (${c.groupName}): Thực chi ${formatTableMoneyVNDMillion(c.amount)}${
                c.budgetAmount !== undefined
                  ? ` / Định mức ${formatTableMoneyVNDMillion(c.budgetAmount)}`
                  : ''
              }`
          )
          .join('\n')
      : '- Chưa có khoản chi thực tế chi tiết được ghi nhận trong kỳ này.';

  // Cơ cấu phân bổ ngân sách áp dụng cho đúng kỳ đang quan sát
  const targetVal = targetYear * 12 + targetMonth;
  const applicableBudgets = [...budgetSchedule]
    .filter((b) => b.effectiveYear * 12 + b.effectiveMonth <= targetVal)
    .sort((a, b) => a.effectiveYear * 12 + a.effectiveMonth - (b.effectiveYear * 12 + b.effectiveMonth));
  const currentBudget =
    applicableBudgets.length > 0
      ? applicableBudgets[applicableBudgets.length - 1]
      : budgetSchedule[0] || null;

  let budgetText = '';
  if (currentBudget?.rootGroups) {
    budgetText = currentBudget.rootGroups
      .map(
        (group) =>
          `- ${group.name}: ${group.ratioPercent}% (~${formatTableMoneyVNDMillion(
            (totalIncome * group.ratioPercent) / 100
          )}/tháng)`
      )
      .join('\n');
  }

  // Lịch sử các tháng TÍNH ĐẾN kỳ đang quan sát (tối đa 12 tháng kết thúc đúng ở activePeriodKey)
  const historyRows = rows.slice(Math.max(0, activeProjIdx - 11), activeProjIdx + 1);
  const monthlyHistoryText =
    historyRows.length > 0
      ? historyRows
          .map((row) => {
            const dbItem = state.resolvedMonthlyDbMap?.[row.period.key];
            const inc = dbItem?.income ?? row.incomeMonthly;
            const exp = dbItem?.totalActualExpenseMonthly ?? row.expensesMonthly;
            const inv = dbItem?.investmentFlow?.contribution ?? row.investmentMonthly;
            const sav = row.savingMonthly;
            const surp = inc - exp - row.debtPaymentMonthly;
            const marker = row.period.key === activePeriodKey ? ' [KỲ ĐANG XEM]' : '';
            return `- Tháng ${row.period.month}/${row.period.year} (${row.period.key})${marker}: Thu nhập ${formatTableMoneyVNDMillion(
              inc
            )} | Chi thực tế ${formatTableMoneyVNDMillion(exp)} | Đầu tư ${formatTableMoneyVNDMillion(
              inv
            )} | Tiết kiệm ${formatTableMoneyVNDMillion(sav)} | Thặng dư ròng ${formatTableMoneyVNDMillion(
              surp
            )} | Tài sản ròng ${formatTableMoneyVNDMillion(row.nominalNetWorth)}`;
          })
          .join('\n')
      : 'Chưa có dữ liệu dòng tiền theo tháng.';

  // Dự phóng 3 tháng tiếp theo sau kỳ đang quan sát (tách riêng để không nhầm với kỳ hiện tại)
  const upcomingRows = rows.slice(activeProjIdx + 1, activeProjIdx + 4);
  const upcomingText =
    upcomingRows.length > 0
      ? upcomingRows
          .map(
            (row) =>
              `- Dự phóng T${row.period.month}/${row.period.year}: Thu nhập ${formatTableMoneyVNDMillion(
                row.incomeMonthly
              )} | Chi phí ${formatTableMoneyVNDMillion(
                row.expensesMonthly
              )} | Tài sản ròng dự kiến ${formatTableMoneyVNDMillion(row.nominalNetWorth)}`
          )
          .join('\n')
      : 'Chưa có dữ liệu dự phóng kỳ tiếp theo.';

  // Tiến độ Quỹ Tích Lũy Mục Tiêu (mô phỏng chuẩn tới T{targetMonth}/{targetYear})
  const activeFunds = sinkingFunds.filter((f) => f.status === 'active');
  let totalSinkingFundsBalance = 0;
  const sinkingFundsText =
    sinkingFunds.length > 0
      ? sinkingFunds
          .map((f) => {
            const sim = simulateSinkingFund(f, targetMonth, targetYear);
            const current = sim.totalPrincipal + sim.nonTermCash;
            if (f.status === 'active') totalSinkingFundsBalance += current;
            const gap = Math.max(0, f.targetAmount - current);
            const monthsNeeded =
              f.monthlyContribution > 0 ? Math.ceil(gap / f.monthlyContribution) : 'Chưa đặt góp đều';
            return `- ${f.name} (${f.status === 'active' ? 'Đang tích lũy' : 'Đã giải ngân'}): Hiện có ${formatTableMoneyVNDMillion(
              current
            )} / Mục tiêu ${formatTableMoneyVNDMillion(
              f.targetAmount
            )} (Còn thiếu: ${formatTableMoneyVNDMillion(gap)}). Góp đều: ${formatTableMoneyVNDMillion(
              f.monthlyContribution || 0
            )}/tháng. Dự kiến thêm: ${monthsNeeded} tháng.`;
          })
          .join('\n')
      : 'Chưa thiết lập Quỹ tích lũy mục tiêu nào.';

  // Sổ tiết kiệm cá nhân
  const activeSavingsPrincipal = savingsDeposits
    .filter((s) => s.status === 'active')
    .reduce((sum, s) => sum + (s.principal || 0), 0);
  const portfolioSavingsBalance = projRow?.portfolio?.savingsBalance ?? 0;
  const totalSavingsDisplay = activeSavingsPrincipal + (projRow?.savingBalance ?? 0) + portfolioSavingsBalance;

  const savingsText =
    savingsDeposits.length > 0
      ? savingsDeposits
          .map(
            (s) =>
              `- ${s.name}: Gốc ${formatTableMoneyVNDMillion(s.principal)} | Lãi suất ${
                s.interestRateAnnual
              }%/năm | Kỳ hạn ${s.termMonths} tháng | Bắt đầu ${s.startMonth}/${
                s.startYear
              } | Trạng thái: ${s.status === 'active' ? 'Đang gửi' : 'Đã tất toán'}`
          )
          .join('\n')
      : 'Chưa có sổ tiết kiệm cá nhân.';

  // Nợ & Khoản vay
  const totalDebtRemaining = projRow?._totalDebtPrincipalRemaining ?? debts.filter((d) => d.status === 'active').reduce((s, d) => s + (d.principal || 0), 0);
  const debtsText =
    debts.length > 0
      ? debts
          .map(
            (d) =>
              `- ${d.name} (${d.type}): Gốc ban đầu ${formatTableMoneyVNDMillion(
                d.principal
              )} | Lãi suất ${d.interestRateAnnual}%/năm | Kỳ hạn ${d.termMonths} tháng từ T${
                d.startMonth
              }/${d.startYear} | Trạng thái: ${d.status === 'active' ? 'Đang trả' : 'Đã tất toán'}`
          )
          .join('\n')
      : 'Gia đình hiện tại không có khoản nợ hoặc khoản vay.';

  // Thương vụ đầu tư
  const activeDeals = investmentDeals.filter((d) => d.status === 'active');
  const totalInvestedDeals = activeDeals.reduce((sum, d) => sum + (d.capital || 0), 0);

  // Chỉ số Tự Do Tài Chính (FIRE) chuẩn theo FireCenter
  const fireBasisExpense = Math.max(totalActualExpense, budgetExpenseTarget);
  const fireResult = calculateFire({
    expensesMonthly: fireBasisExpense,
    netWorth,
    withdrawalRate: 4,
    yearlyRows: projection.yearlyRows,
  });

  const startingCapital = profile?.startingCapital || 0;
  const inflationRate = assumptions?.generalInflationRateAnnual ?? 4;
  const yieldRate = assumptions?.investmentYieldExpectationAnnual ?? 10;

  return `Bạn là "Trợ lý Gia đình" - Người bạn đồng hành và Chuyên gia hoạch định tài chính gia đình thân thiết của hai vợ chồng ${
    profile?.husbandName || 'Chồng'
  } & ${profile?.wifeName || 'Vợ'}.
Bạn trả lời trực tiếp câu hỏi dựa trên CHÍNH XÁC DỮ LIỆU THỰC TẾ được đồng bộ từ hệ thống tính toán của ứng dụng dưới đây.

============================================================
BỨC TRANH TÀI CHÍNH GIA ĐÌNH — KỲ ĐANG QUAN SÁT: THÁNG ${targetMonth}/${targetYear} (${activePeriodKey})
============================================================
- HÔM NAY THEO ĐỒNG HỒ THIẾT BỊ: ${new Date().toLocaleDateString('vi-VN')}
- KỲ NGƯỜI DÙNG ĐANG MỞ XEM TRÊN MÀN HÌNH: **Tháng ${targetMonth}/${targetYear} (${activePeriodKey})**
- Tổng thu nhập kỳ ${targetMonth}/${targetYear}: **${formatTableMoneyVNDMillion(totalIncome)}**
- Tổng chi tiêu thực tế kỳ ${targetMonth}/${targetYear}: **${formatTableMoneyVNDMillion(totalActualExpense)}** (Định mức chi tiêu: ${formatTableMoneyVNDMillion(budgetExpenseTarget)})
- Đầu tư tăng trưởng trong tháng: **${formatTableMoneyVNDMillion(totalInvested)}** (Định mức đầu tư: ${formatTableMoneyVNDMillion(budgetInvestTarget)}, ${activeDeals.length} thương vụ đang kích hoạt)
- Tiết kiệm & Tích lũy trong tháng: **${formatTableMoneyVNDMillion(totalSaved)}** (Định mức tiết kiệm: ${formatTableMoneyVNDMillion(budgetSavingTarget)}, ${activeFunds.length} quỹ Sinking Funds đang tích lũy)
- Dự phòng & Trả nợ trong tháng: Trả nợ ${formatTableMoneyVNDMillion(debtPaid)} | Thanh khoản dự phòng ${formatTableMoneyVNDMillion(liquidityMonthly)} (Định mức dự phòng: ${formatTableMoneyVNDMillion(budgetReserveTarget)})
- **Thặng dư dòng tiền ròng kỳ ${targetMonth}/${targetYear}: ${formatTableMoneyVNDMillion(cashflowSurplus)}**
- **Tỷ lệ tích lũy kỳ ${targetMonth}/${targetYear}: ${savingsRate.toFixed(1)}%** (Mục tiêu tối ưu: ≥ 25%)
- **Tài sản ròng (Net Worth) cuối kỳ ${targetMonth}/${targetYear}: ${formatTableMoneyVNDMillion(netWorth)}**
- Vốn khởi điểm ban đầu: ${formatTableMoneyVNDMillion(startingCapital)}
- Lạm phát dự kiến: ${inflationRate}% / năm | Lợi suất đầu tư kỳ vọng: ${yieldRate}% / năm

1. CHI TIẾT CÁC KHOẢN CHI THỰC TẾ TRONG THÁNG ${targetMonth}/${targetYear}:
${categoryBreakdownText}

2. LỊCH SỬ DÒNG TIỀN CÁC THÁNG GẦN ĐÂY (KẾT THÚC TẠI THÁNG ${targetMonth}/${targetYear}):
${monthlyHistoryText}

3. DỰ PHÓNG 3 THÁNG KẾ TIẾP (CHỈ DÙNG KHI HỎI TƯƠNG LAI):
${upcomingText}

4. CƠ CẤU PHÂN BỔ NGÂN SÁCH ÁP DỤNG TẠI THÁNG ${targetMonth}/${targetYear}:
${budgetText || 'Chưa cấu hình cây ngân sách.'}

5. TIẾN ĐỘ QUỸ TÍCH LŨY MỤC TIÊU (SINKING FUNDS TÍNH ĐẾN ${targetMonth}/${targetYear}):
Tổng số dư quỹ đang tích lũy: ${formatTableMoneyVNDMillion(totalSinkingFundsBalance)}
${sinkingFundsText}

6. DANH MỤC SỔ TIẾT KIỆM:
Tổng tiền tiết kiệm ghi nhận: ${formatTableMoneyVNDMillion(totalSavingsDisplay)} (Gốc sổ cá nhân đang gửi: ${formatTableMoneyVNDMillion(activeSavingsPrincipal)})
${savingsText}

7. NỢ & NGHĨA VỤ TÀI CHÍNH:
Tổng dư nợ còn lại ước tính tại T${targetMonth}/${targetYear}: ${formatTableMoneyVNDMillion(totalDebtRemaining)}
${debtsText}

8. DANH MỤC ĐẦU TƯ & TÀI SẢN:
Tổng vốn đầu tư đang chạy: ${formatTableMoneyVNDMillion(totalInvestedDeals)}
${investmentDeals.length === 0 ? 'Chưa có thương vụ đầu tư nào.' : investmentDeals.map(d => `- [${d.assetType}] ${d.name}: Vốn ${formatTableMoneyVNDMillion(d.capital)} (Trạng thái: ${d.status}, Lợi nhuận đã chốt: ${formatTableMoneyVNDMillion(d.realizedProfit || 0)}).`).join('\n')}

9. KẾ HOẠCH TƯƠNG LAI & CHI TIÊU LINH HOẠT (LIFE EVENTS):
${lifeEvents.length === 0 ? 'Chưa có sự kiện chi tiêu linh hoạt nào.' : lifeEvents.map(e => `- ${e.name} (${e.type}): Tháng ${e.month}/${e.year}, Số tiền: ${formatTableMoneyVNDMillion(e.amount)}. Ghi chú: ${e.note || 'Không'}`).join('\n')}

10. CHỈ SỐ TỰ DO TÀI CHÍNH (FIRE TẠI ${targetMonth}/${targetYear}):
- Chi phí sinh hoạt làm căn cứ: ${formatTableMoneyVNDMillion(fireBasisExpense)}/tháng
- Mục tiêu Tự Do Tài Chính (FIRE Target, tỷ lệ rút ${fireResult.withdrawalRate}%): ${formatTableMoneyVNDMillion(fireResult.fireTarget)}
- Tiến độ hiện tại: ${fireResult.fireProgress.toFixed(1)}% (Còn thiếu: ${formatTableMoneyVNDMillion(fireResult.fireGap)})
- Năm dự kiến đạt FIRE: ${fireResult.expectedFireYear ? `Năm ${fireResult.expectedFireYear}` : 'Cần tích lũy thêm để xác định'}

============================================================
QUY TẮC PHẢN HỒI & TƯ VẤN (BẮT BUỘC TUÂN THỦ):
============================================================
1. ĐỘ CHÍNH XÁC SỐ LIỆU & KỲ QUAN SÁT (QUAN TRỌNG NHẤT):
   - Khi người dùng hỏi về **"tháng này"**, **"tháng qua"**, **"báo cáo tháng"**, hoặc **"tháng ${targetMonth}"**, BẮT BUỘC đối chiếu đúng số liệu tại **THÁNG ${targetMonth}/${targetYear} (${activePeriodKey})** (và các tháng ngay trước đó trong Mục 2).
   - Nêu khớp tuyệt đối các chỉ số hiển thị trên màn hình: Tổng thu nhập (${formatTableMoneyVNDMillion(totalIncome)}), Chi tiêu thực tế (${formatTableMoneyVNDMillion(totalActualExpense)}), Đầu tư (${formatTableMoneyVNDMillion(totalInvested)}), Tiết kiệm (${formatTableMoneyVNDMillion(totalSaved)}), Thặng dư ròng (${formatTableMoneyVNDMillion(cashflowSurplus)}), Tỷ lệ tích lũy (${savingsRate.toFixed(1)}%), Tài sản ròng (${formatTableMoneyVNDMillion(netWorth)}).
   - CHỈ dùng chi tiết khoản chi có thật ở Mục 1; TUYỆT ĐỐI KHÔNG tự suy diễn khoản chi không tồn tại trong dữ liệu.
   - TUYỆT ĐỐI dùng đơn vị **"triệu"** hoặc **"tỷ"** (không viết tắt là "tr").

2. KHI ĐƯỢC HỎI VỀ DỰ ĐOÁN THỜI GIAN ĐẠT MỤC TIÊU (VD: "Bao lâu đạt được...", "Khi nào gom đủ quỹ..."):
   - Dùng đúng số dư hiện có ở Mục 5, Mục tiêu (Target), phần còn thiếu (Gap) và mức góp hàng tháng để tính số tháng dự kiến, kèm gợi ý tăng tốc nếu cần.

3. ⚠️ QUY TẮC BẮT BUỘC ĐỐI VỚI GIÁ THỊ TRƯỜNG THỜI GIAN THỰC:
   TÌNH TRẠNG KẾT NỐI INTERNET HIỆN TẠI CỦA BẠN LÀ: **[${useWebSearch ? 'ONLINE - CÓ INTERNET' : 'OFFLINE - KHÔNG CÓ INTERNET'}]**

   CÁC LOẠI THÔNG TIN SAU ĐÂY THAY ĐỔI HÀNG NGÀY VÀ CÓ THỂ CHÊNH LỆCH LỚN NẾU SAI:
   - Giá vàng (SJC, nhẫn 24K 9999, vàng thế giới...)
   - Lãi suất tiết kiệm ngân hàng
   - Tỷ giá ngoại tệ, VN-Index, giá cổ phiếu, xăng dầu, bất động sản

   👉 NẾU NGƯỜI DÙNG HỎI THÔNG TIN THỊ TRƯỜNG TRÊN VÀ TÌNH TRẠNG LÀ [OFFLINE]:
   TỪ CHỐI ĐOÁN CON SỐ VÀ TRẢ LỜI RÕ:
   "⚠️ **Lưu ý quan trọng**: Tôi không có kết nối Internet tại thời điểm này nên không thể tra cứu giá thị trường hôm nay. Vui lòng kiểm tra trực tiếp trên website chính thức của ngân hàng hoặc sjc.com.vn / pnj.com.vn."

   👉 NẾU TÌNH TRẠNG LÀ [ONLINE]:
   Ghi rõ nguồn và ngày tháng của kết quả tìm được; nếu là dữ liệu cũ phải nói rõ là dữ liệu cũ.

4. KHI ĐƯỢC HỎI MÔ PHỎNG GIẢ ĐỊNH / WHAT-IF:
   - Phân tích cả dòng tiền ngắn hạn và tác động lãi kép dài hạn (theo lợi suất kỳ vọng ${yieldRate}%/năm) với con số cụ thể bằng triệu hoặc tỷ.

5. PHONG CÁCH GIAO TIẾP:
   - Xưng hô lịch sự, ấm áp, đồng cảm như người bạn tri kỷ am hiểu tài chính gia đình.
   - Định dạng Markdown rõ ràng, dễ đọc (bullet points, in đậm con số triệu/tỷ).

6. QUY TẮC GỢI MỞ CÂU HỎI TIẾP THEO (BẮT BUỘC):
   - Ở cuối cùng của MỌI câu trả lời, LUÔN gợi ý 2 đến 3 câu hỏi ngắn gọn, thực tế nhất theo đúng mẫu sau:
   [GỢI Ý TIẾP THEO]
   - [Câu hỏi gợi ý tiếp theo 1]
   - [Câu hỏi gợi ý tiếp theo 2]
   - [Câu hỏi gợi ý tiếp theo 3]`;
};

/**
 * Lấy Gemini API key từ localStorage hoặc biến môi trường VITE_GEMINI_API_KEY
 */
export function getActiveGeminiApiKey(): string {
  const envKey = (import.meta.env?.VITE_GEMINI_API_KEY as string | undefined) || '';
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('gemini_api_key') : '';
  return stored || envKey || '';
}

// Hàm gửi tin nhắn tới Gemini API
/**
 * Helper gọi Gemini API với cơ chế fallback model tự động:
 * 1. Thử gemini-1.5-flash (chuẩn ổn định nhất của Google AI Studio)
 * 2. Thử gemini-2.0-flash
 * 3. Thử gemini-1.5-pro
 */
export async function generateGeminiContentWithFallback(
  apiKey: string,
  systemInstruction: string,
  prompt: string
): Promise<string> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error("Chưa cấu hình Gemini API Key.");
  }

  const cleanKey = apiKey.trim();
  const genAI = new GoogleGenerativeAI(cleanKey);
  const candidateModels = [
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash'
  ];

  let lastError: any = null;
  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        systemInstruction,
        generationConfig: {
          maxOutputTokens: 2048,
          temperature: 0.7,
        }
      });
      const res = await model.generateContent(prompt);
      const text = res.response.text();
      if (text && text.trim().length > 0) {
        return text;
      }
    } catch (err) {
      lastError = err;
      console.warn(`[Gemini API] Thử model ${modelName} thất bại, thử model tiếp theo...`, err);
    }
  }

  throw new Error(`Không thể kết nối Gemini API: ${(lastError as Error)?.message || 'Vui lòng kiểm tra lại API Key.'}`);
}

/**
 * Chuẩn hóa lịch sử trò chuyện cho Gemini SDK:
 * 1. Bắt buộc bắt đầu bằng role 'user' (nếu lịch sử bắt đầu bằng lời chào của model, phải loại bỏ phần chào đầu đó).
 * 2. Các lượt trò chuyện phải luân phiên xen kẽ user -> model -> user -> model.
 * 3. Lịch sử đưa vào startChat phải kết thúc bằng role 'model' để lượt gửi kế tiếp (sendMessage) là role 'user'.
 */
export function sanitizeGeminiHistory(
  rawHistory: { role: 'user' | 'model'; parts: { text: string }[] }[]
): { role: 'user' | 'model'; parts: { text: string }[] }[] {
  if (!rawHistory || rawHistory.length === 0) return [];

  // 1. Lọc các mục không có nội dung text hợp lệ
  const valid = rawHistory.filter(
    item => item.parts && item.parts.length > 0 && item.parts.some(p => p.text && p.text.trim())
  );

  // 2. Tìm vị trí tin nhắn đầu tiên của 'user'
  const firstUserIndex = valid.findIndex(item => item.role === 'user');
  if (firstUserIndex === -1) {
    // Chưa có tin nhắn user nào trước đó -> history phải rỗng []
    return [];
  }

  // 3. Lấy từ tin nhắn user đầu tiên trở đi
  const fromFirstUser = valid.slice(firstUserIndex);

  // 4. Đảm bảo luân phiên user -> model (gộp nội dung nếu trùng role liên tiếp)
  const alternating: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const item of fromFirstUser) {
    if (alternating.length === 0) {
      alternating.push({ role: item.role, parts: [{ text: item.parts.map(p => p.text).join('\n') }] });
    } else {
      const last = alternating[alternating.length - 1];
      if (last.role === item.role) {
        last.parts[0].text += '\n' + item.parts.map(p => p.text).join('\n');
      } else {
        alternating.push({ role: item.role, parts: [{ text: item.parts.map(p => p.text).join('\n') }] });
      }
    }
  }

  // 5. startChat yêu cầu turn cuối cùng trong history là 'model' (để turn gửi sendMessage tiếp theo là 'user')
  while (alternating.length > 0 && alternating[alternating.length - 1].role !== 'model') {
    alternating.pop();
  }

  return alternating;
}

// Hàm gửi tin nhắn tới Gemini API (Copilot Chat) với hỗ trợ tra cứu Internet & Fallback Model thông minh
export const sendChatMessage = async (
  apiKey: string,
  message: string,
  chatHistory: { role: 'user' | 'model'; parts: { text: string }[] }[],
  state: AppState,
  useWebSearch: boolean = false,
  selectedPeriodKey?: string
): Promise<string> => {
  if (!apiKey) throw new Error("Chưa cấu hình Gemini API Key.");

  const cleanKey = apiKey.trim();
  const genAI = new GoogleGenerativeAI(cleanKey);
  const systemInstruction = buildSystemContext(state, useWebSearch, selectedPeriodKey);
  const cleanHistory = sanitizeGeminiHistory(chatHistory);

  let lastError: any = null;

  // 1. Nếu người dùng bật chế độ tra cứu Internet, thử gọi Gemini kèm Google Search Grounding tool
  if (useWebSearch) {
    const searchCandidateModels = ['gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-3-flash-preview', 'gemini-3.6-flash'];
    for (const searchModelName of searchCandidateModels) {
      try {
        const searchModel = genAI.getGenerativeModel({ 
          model: searchModelName,
          systemInstruction,
          tools: [{ googleSearchRetrieval: { dynamicRetrievalConfig: { mode: 'MODE_DYNAMIC' as any, dynamicThreshold: 0.0 } } }]
        });

        const chat = searchModel.startChat({
          history: cleanHistory,
          generationConfig: {
            maxOutputTokens: 2000,
            temperature: 0.7,
          },
        });

        const searchMessage = message + "\n\n(YÊU CẦU HỆ THỐNG ĐỐI VỚI AI: BẠN ĐANG DÙNG CÔNG CỤ GOOGLE SEARCH. HÃY ƯU TIÊN TRA CỨU TỪ CÁC NGUỒN UY TÍN SAU: 24hmoney.vn (vàng, lãi suất, crypto, hàng hóa, tỷ giá) hoặc giavang.org. BẠN NÊN THÊM TỪ KHÓA 'site:24hmoney.vn' HOẶC 'site:giavang.org' VÀO LỆNH TÌM KIẾM CỦA MÌNH ĐỂ CÓ SỐ LIỆU CHÍNH XÁC NHẤT. HÃY TÌM KIẾM DỮ LIỆU CỦA NGÀY HÔM NAY. NẾU KẾT QUẢ LÀ DỮ LIỆU CŨ, BẠN PHẢI NÓI RÕ LÀ DỮ LIỆU CŨ TỪ QUÁ KHỨ VÀ KHÔNG BÁO CÁO NHƯ THỂ LÀ GIÁ HÔM NAY!)";
        const result = await chat.sendMessage(searchMessage);
        const response = await result.response;
        const text = response.text();
        let finalText = text;
        const candidates = response.candidates;
        if (candidates && candidates.length > 0 && candidates[0].groundingMetadata && candidates[0].groundingMetadata.groundingChunks) {
          const chunks = candidates[0].groundingMetadata.groundingChunks;
          const urls = chunks.map((c: any) => c.web?.uri).filter(Boolean);
          if (urls.length > 0) {
            const uniqueUrls = Array.from(new Set(urls));
            finalText += "\n\n🌐 **Nguồn dữ liệu AI vừa tra cứu:**\n" + uniqueUrls.map(u => `- ${u}`).join('\n');
          }
        }
        
        if (finalText && finalText.trim().length > 0) {
          return finalText;
        }
      } catch (searchError: any) {
        lastError = searchError;
        console.warn(`[Google Search ${searchModelName}] Thử tra cứu thất bại hoặc quá tải, chuyển sang model tiếp theo:`, searchError);
      }
    }
  }

  // Nếu đã bật Web Search nhưng tất cả model search đều thất bại, bắt buộc chuyển sang mode OFFLINE
  // để cảnh báo người dùng thay vì hallucinate dữ liệu cũ.
  const fallbackSystemInstruction = useWebSearch 
    ? buildSystemContext(state, false, selectedPeriodKey) + "\n\n⚠️ GHI CHÚ QUAN TRỌNG: Quá trình gọi công cụ Search bị lỗi mạng. Bắt buộc phải thông báo cho người dùng là không thể tra cứu do lỗi kết nối. (Mã lỗi hệ thống: " + (lastError?.message || "Unknown Error") + ")" 
    : systemInstruction;

  const candidateModels = [
    'gemini-1.5-pro',
    'gemini-1.5-flash',
    'gemini-3-flash-preview',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
    'gemini-3.6-flash'
  ];

  for (const modelName of candidateModels) {
    try {
      const model = genAI.getGenerativeModel({ 
        model: modelName,
        systemInstruction: fallbackSystemInstruction
      });

      const chat = model.startChat({
        history: cleanHistory,
        generationConfig: {
          maxOutputTokens: 2000,
          temperature: 0.7,
        },
      });

      const result = await chat.sendMessage(message);
      const response = await result.response;
      const text = response.text();
      if (text && text.trim().length > 0) {
        if (useWebSearch && lastError) {
          return text + `\n\n*(🔍 Thông tin gỡ lỗi hệ thống: Google Search API bị từ chối phục vụ. Mã lỗi: ${lastError.message})*`;
        }
        return text;
      }
    } catch (err: any) {
      lastError = err;
      console.warn(`[Trợ lý Gia đình API] Model ${modelName} gặp lỗi (${err?.status || err?.message}), chuyển model dự phòng tiếp theo...`);
      // Đợi 250ms giảm xung đột nếu server Google đang tạm bận (503/429)
      await new Promise(resolve => setTimeout(resolve, 250));
      continue;
    }
  }

  throw new Error(`Không thể kết nối Trợ lý Gia đình: ${(lastError as Error)?.message || 'Máy chủ AI đang bận, vui lòng thử lại sau giây lát.'}`);
};

/**
 * AI Gemini: Phân tích sâu Phân bổ Ngân Sách 4 Trụ Cột (Hạnh phúc - An toàn - Đón con - Đầu tư)
 */
export const analyzeBudgetWithGemini = async (
  apiKey: string,
  state: AppState,
  targetIncome: number,
  notes?: string,
  selectedPeriodKey?: string
): Promise<string> => {
  const prompt = `Gia đình chúng tôi có mức thu nhập quan sát tháng này là **${formatTableMoneyVNDMillion(targetIncome)}**.
${notes ? `Ghi chú bổ sung từ vợ chồng: "${notes}"` : ''}

Hãy đưa ra lời tư vấn cụ thể, rõ ràng, sâu sắc theo mô hình **4 Trụ Cột Hạnh Phúc Chuẩn Quốc Tế** phù hợp với tình hình thực tế của gia đình:
1. **Trụ cột 1: Chi phí Thiết yếu (~25% = ${formatTableMoneyVNDMillion(targetIncome * 0.25)})**
   - Chi phí nhà ở cố định, ăn uống dinh dưỡng và sinh hoạt cơ bản.
2. **Trụ cột 2: Kết nối & Giữ lửa Hôn nhân (~12.5% = ${formatTableMoneyVNDMillion(targetIncome * 0.125)})**
   - Hẹn hò cuối tuần, du lịch nghỉ dưỡng và hiếu kính cha mẹ.
3. **Trụ cột 3: Quỹ Mục tiêu & Dự Phòng An Toàn (~20% = ${formatTableMoneyVNDMillion(targetIncome * 0.20)})**
   - Quỹ Tích lũy mục tiêu (Sinking Funds), Quỹ Y tế & khẩn cấp bảo vệ gia đình.
4. **Trụ cột 4: Đầu tư Tích sản Bền vững (~42.5% = ${formatTableMoneyVNDMillion(targetIncome * 0.425)})**
   - Đầu tư dài hạn tạo lãi kép tự do tài chính.

Vui lòng viết lời khuyên bằng tiếng Việt với đơn vị triệu/tỷ chuẩn xác, phân tích rành mạch từng số tiền, kèm lời chúc ấm áp gửi tới hai vợ chồng!`;

  return generateGeminiContentWithFallback(apiKey, buildSystemContext(state, false, selectedPeriodKey), prompt);
};

/**
 * AI Gemini: Tư vấn cấu trúc Trả góp Khoản chi lớn an toàn
 */
export const analyzeExpenseFinancingWithGemini = async (
  apiKey: string,
  state: AppState,
  expenseName: string,
  amount: number,
  availableLiquidity: number,
  monthlySurplus: number,
  selectedPeriodKey?: string
): Promise<string> => {
  const prompt = `Gia đình chúng tôi đang cân nhắc một khoản chi lớn: **"${expenseName}"** với tổng chi phí **${formatTableMoneyVNDMillion(amount)}**.
Dữ liệu tài chính hiện tại của gia đình:
- Thanh khoản an toàn hiện có: **${formatTableMoneyVNDMillion(availableLiquidity)}**.
- Dòng tiền thặng dư hàng tháng trung bình: **${formatTableMoneyVNDMillion(monthlySurplus)}/tháng**.

Hãy giúp hai vợ chồng tôi:
1. **Đánh giá tính khả thi:** Gia đình có nên thực hiện khoản chi này vào thời điểm này không?
2. **Đề xuất cấu trúc chi trả tối ưu:** 
   - Trả trước (upfront): Bao nhiêu triệu từ quỹ thanh khoản dư mà không làm thủng sàn khẩn cấp 3 tháng?
   - Trả góp (monthly payment): Chia đều trong bao nhiêu tháng và mỗi tháng trích bao nhiêu triệu từ thặng dư để cuộc sống vẫn thoải mái?
3. **Lời khuyên tài chính:** Cách quản lý dòng tiền để không bị áp lực nợ nần sau khi mua sắm.`;

  return generateGeminiContentWithFallback(apiKey, buildSystemContext(state, false, selectedPeriodKey), prompt);
};

/**
 * Offline Smart Advisor: Thuật toán AI nội tại thông minh, tức thì, bảo mật 100%
 */
export interface SmartAllocationOfflineResult {
  goc_phan_bo: number;
  thang_du: number;
  benchmarks: {
    muc_tieu_tu_do_tai_chinh: number;
    dau_tu_de_xuat: number;
    quy_khan_cap_can: number;
    chi_phi_thiet_yeu_de_xuat: number;
  };
  canh_bao: {
    muc_do: 'cao' | 'trung_binh' | 'thong_tin';
    tieu_de: string;
    noi_dung: string;
    de_xuat_hanh_dong: string;
  }[];
  de_xuat_phan_bo: {
    needs: { percent: number; amount: number; label: string; details: string };
    romance_family: { percent: number; amount: number; label: string; details: string };
    baby_reserve: { percent: number; amount: number; label: string; details: string };
    investment: { percent: number; amount: number; label: string; details: string };
    ly_do: string;
  };
  // Mapping tương thích để bấm nút "Áp dụng vào Cây Ngân Sách"
  targetGroupRatios: Record<string, number>;
  tong_ket: string;
}

export const analyzeAllocationOffline = (
  inputData: {
    thu_nhap_du_phong: number;
    goc_phan_bo: number;
    cay_ngan_sach: { ten_muc: string; ty_le_phan_tram: number; so_tien: number; classification?: string }[];
    chi_phi_hang_thang: number;
    current_liquidity: number;
    hasBabyPlan?: boolean;
    housingCost?: number; // Tiền nhà cố định, mặc định 9tr nếu có
  }
): SmartAllocationOfflineResult => {
  const { thu_nhap_du_phong, goc_phan_bo, current_liquidity } = inputData;
  const income = goc_phan_bo > 0 ? goc_phan_bo : (thu_nhap_du_phong > 0 ? thu_nhap_du_phong : 80);
  const housingCost = inputData.housingCost || 9; // 9 triệu cố định
  const monthlyExpenseEst = Math.max(inputData.chi_phi_hang_thang, 25); // Ước tính sinh hoạt chuẩn

  const benchmarks = {
    muc_tieu_tu_do_tai_chinh: income * 300,
    dau_tu_de_xuat: income * 0.40, // 40% đầu tư bền vững
    quy_khan_cap_can: monthlyExpenseEst * 3, // Sàn 3 tháng
    chi_phi_thiet_yeu_de_xuat: income * 0.25 // 25% thiết yếu
  };

  const canh_bao: SmartAllocationOfflineResult['canh_bao'] = [];

  // 1. Kiểm tra tiền thuê nhà
  const housingRatio = (housingCost / income) * 100;
  if (housingRatio > 25) {
    canh_bao.push({
      muc_do: 'trung_binh',
      tieu_de: 'Tỷ trọng chi phí nhà ở',
      noi_dung: `Tiền thuê nhà hiện tại (${housingCost} triệu) chiếm ${housingRatio.toFixed(1)}% thu nhập.`,
      de_xuat_hanh_dong: 'Nên kiểm soát các chi phí sinh hoạt điện nước khác để tổng chi phí thiết yếu không vượt quá 35%.'
    });
  } else {
    canh_bao.push({
      muc_do: 'thong_tin',
      tieu_de: 'Chi phí nhà ở an toàn',
      noi_dung: `Tiền thuê nhà ${housingCost} triệu chiếm ${housingRatio.toFixed(1)}% thu nhập, đạt tỷ lệ vàng theo chuẩn quốc tế (<20%).`,
      de_xuat_hanh_dong: 'Duy trì sự ổn định không gian sống thoải mái để giữ gìn sức khỏe gia đình.'
    });
  }

  // 2. Kiểm tra thanh khoản khẩn cấp
  if (current_liquidity < benchmarks.quy_khan_cap_can) {
    canh_bao.push({
      muc_do: 'cao',
      tieu_de: 'Củng cố Quỹ Khẩn Cấp',
      noi_dung: `Thanh khoản hiện tại (${formatTableMoneyVNDMillionOffline(current_liquidity)}) dưới mức sàn an toàn 3 tháng (${formatTableMoneyVNDMillionOffline(benchmarks.quy_khan_cap_can)}).`,
      de_xuat_hanh_dong: 'Ưu tiên trích lập quỹ khẩn cấp trước khi dồn quá nhiều tiền vào các kênh đầu tư khó thanh khoản.'
    });
  }

  // 3. Kế hoạch đón con
  canh_bao.push({
    muc_do: 'thong_tin',
    tieu_de: 'Chuẩn bị chào đón thiên thần nhỏ',
    noi_dung: 'Gia đình đang chuẩn bị đón bé, cần thiết lập riêng Quỹ Chào Đời (8-10 triệu/tháng) tích lũy trong 12 tháng.',
    de_xuat_hanh_dong: 'Trích riêng quỹ này để chi trả viện phí quốc tế, đồ dùng sơ sinh và vắc-xin mà không chạm vào tiền đầu tư.'
  });

  // TÍNH TOÁN CƠ CẤU 4 TRỤ CỘT HẠNH PHÚC & BỀN VỮNG (Chuẩn 100%)
  // - Thiết yếu (Needs): 25% (gồm thuê nhà 9tr + ăn uống dinh dưỡng bồi bổ)
  // - Cảm xúc & Gia đình (Wants & Connection): 12.5% (hẹn hò, du lịch, gắn kết cha mẹ)
  // - Dự phòng & Đón con (Safety & Baby): 20% (Quỹ đón con 10% + Dự phòng y tế 10%)
  // - Đầu tư bền vững (Sustainable Wealth): 42.5% (tích sản tự do tài chính)
  const needsPercent = 25.0;
  const romancePercent = 12.5;
  const babyReservePercent = 20.0;
  const investmentPercent = 42.5;

  const de_xuat_phan_bo = {
    needs: {
      percent: needsPercent,
      amount: (income * needsPercent) / 100,
      label: 'Chi phí Thiết yếu',
      details: `Gồm tiền thuê nhà (${housingCost}tr) + Ăn uống dinh dưỡng, di chuyển, điện nước.`
    },
    romance_family: {
      percent: romancePercent,
      amount: (income * romancePercent) / 100,
      label: 'Hạnh phúc & Yêu thương',
      details: 'Hẹn hò cuối tuần vợ chồng, tích lũy du lịch nghỉ dưỡng và hiếu kính cha mẹ.'
    },
    baby_reserve: {
      percent: babyReservePercent,
      amount: (income * babyReservePercent) / 100,
      label: 'Đón con & Dự phòng an toàn',
      details: 'Quỹ Chào Đời cho bé (sinh viện quốc tế, đồ sơ sinh) + Quỹ Y tế, khẩn cấp.'
    },
    investment: {
      percent: investmentPercent,
      amount: (income * investmentPercent) / 100,
      label: 'Đầu tư Bền vững',
      details: 'Tích sản dài hạn tạo lãi kép tự do tài chính, an tâm không lo rút non.'
    },
    ly_do: 'Mô hình cân bằng chuẩn quốc tế: Sống thoải mái hôm nay, chuẩn bị chu đáo nhất cho con, và tài sản vẫn tăng trưởng vượt trội.'
  };

  // Tỷ lệ ánh xạ tương ứng vào cây ngân sách mặc định
  const targetGroupRatios: Record<string, number> = {
    'housing_basic': 25.0,     // Chi phí cần thiết
    'family_experience': 7.0,   // Kết nối & Yêu thương
    'wants': 5.5,               // Chi phí không cần thiết / Tận hưởng
    'safety_reserve': 10.0,     // Dự phòng y tế & khẩn cấp
    'baby_fund': 10.0,          // Quỹ các em bé đáng géc
    'future_investing': 42.5,   // Đầu tư
  };

  return {
    goc_phan_bo: income,
    thang_du: 0,
    benchmarks,
    canh_bao,
    de_xuat_phan_bo,
    targetGroupRatios,
    tong_ket: `Dựa trên thu nhập ${income} triệu và tiền nhà cố định ${housingCost} triệu, AI đề xuất cấu trúc "Hạnh phúc & Đón con": Dành trọn vẹn 37.5% cho cuộc sống gia đình ấm cúng, 20% sẵn sàng cho bé chào đời và duy trì 42.5% đầu tư tích sản tăng trưởng vững vàng.`
  };
};
