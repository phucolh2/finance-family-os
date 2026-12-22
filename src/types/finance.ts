import type { AssetConfig } from './portfolio';
import type { FundingSourceId } from '../constants/fundingSources';
import type { LifecycleProps } from './ledger';

export interface FamilyProfile {
  husbandName: string;
  wifeName: string;
  husbandAgeAtStart: number;
  wifeAgeAtStart: number;
  planningStartMonth: number; // 1-12
  planningStartYear: number;
  planningEndMonth: number;   // 1-12
  planningEndYear: number;
  currency: 'VND_MILLION';
  lockedUntilPeriod?: string;
  startingCapital?: number;
  husbandMessenger?: string;
  wifeMessenger?: string;
}

export interface TimelinePeriod {
  index: number;
  key: string; // YYYY-MM
  month: number;
  year: number;
  husbandAge: number;
  wifeAge: number;
}

export interface IncomeCategory {
  id: string;
  name: string;
  type: 'active' | 'passive';
  isDefault?: boolean;
}

export type IncomeType = string;

export interface IncomeScheduleItem extends Partial<LifecycleProps> {
  id: string;
  effectiveMonth: number;
  effectiveYear: number;
  incomeMonthly: number;
  incomeGrowthRateAnnual?: number;
  incomeType?: IncomeType;
  note?: string;
}

export interface LifeStage {
  id: string;
  name: string;
  fromYear: number;
  toYear: number;
  incomeMonthly: number;
  parentsMonthly: number;
  notes?: string;
}

export type LifeEventOrigin =
  | 'manual'
  | 'sinking_fund'
  | 'reconciliation'
  | 'bank_import'
  | 'ai_advisor'
  | 'transfer';

export interface LifeEvent extends Partial<LifecycleProps> {
  id: string;
  month: number;
  year: number;
  name: string;
  type:
    | 'child_birth'
    | 'buy_property'
    | 'buy_car'
    | 'medical'
    | 'travel'
    | 'education'
    | 'home_renovation'
    | 'wedding'
    | 'large_purchase'
    | 'family_support'
    | 'tech_gadget'
    | 'home_appliances'
    | 'personal_development'
    | 'networking_festivals'
    | 'vehicle_maintenance'
    | 'pet_care'
    | 'hobbies_sports'
    | 'business_venture'
    | 'other';
  amount: number;
  source: string; // Used to be strict literal, now dynamic string
  targetAssetId?: string;
  recurringMonthlyImpact?: number;
  recurringDurationMonths?: number; // Số kỳ tác động hàng tháng. 0/undefined = vô hạn
  recurringMonthlyImpactFund?: number;
  recurringDurationMonthsFund?: number;
  recurringFundingSource?: string; // Nguồn chi trả hàng tháng (groupId). Nếu có → trừ quỹ dư thay vì cộng ngân sách phân bổ
  affectsNetWorth: boolean;
  note?: string;
  isMilestone?: boolean; // Đánh dấu sự kiện là Cột mốc quan trọng
  spendingCategory?: string; // Lớp Tiêu sản: "groupId/childId" e.g. "housing_basic/rent"
  origin?: LifeEventOrigin;
  originDetail?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface NonTermInterestRatePeriod {
  startMonth: number;
  startYear: number;
  rateAnnual: number;
}

export interface Assumptions {
  generalInflationRateAnnual: number;
  educationInflationRateAnnual: number;
  medicalInflationRateAnnual: number;
  investmentYieldExpectationAnnual: number;
  savingsInterestRateAnnual: number;
  nonTermInterestRateSchedule?: NonTermInterestRatePeriod[];
}

export interface ResolvedMonthlyDbItem {
  periodKey: string; // YYYY-MM
  month: number;
  year: number;
  income: number; // resolved income in triệu VND
  expectedReturnAnnual: number; // portfolio weighted average expected return rate, e.g. 8.0
  budgetRatios: Record<string, number>;
  budgetAmounts: Record<string, number>;
  budgetAmountsByCategory?: Record<string, number>;
  investmentFlow?: {
    beginningBalance: number;
    contribution: number;
    pnl: number;
    endingBalance: number;
    invested: number;
    planned: number;
    idle: number;
  };
  totalActualExpenseMonthly?: number;
  actualExpenseCategories?: Record<string, number>;
  actualExpenseByGroup?: Record<string, number>;
}

export interface InvestmentDeal {
  id: string;
  assetType: 'fx_reserve_usd' | 'gold' | 'real_estate' | 'stocks' | 'crypto';
  name: string;
  capital: number; // in VND Million
  startMonth: number;
  startYear: number;
  status: 'active' | 'settled';
  endMonth?: number;
  endYear?: number;
  realizedProfit?: number; // realized profit/loss in VND Million
  isEarmarked?: boolean; // If true, this is earmarked cash and does not generate ROI
  expectedSavingRate?: number; // Saving interest rate for earmarked deals (%/year)
  savingTermMonths?: number;   // Term of the savings period for earmarked deal (months)
  withdrawals?: WithdrawalEvent[]; // For partial withdrawal / capital liquidation
  cashflowEvents?: DealCashflowEvent[]; // Dòng tiền thực tế (Cổ tức, chia lợi nhuận, v.v.)
  dealType?: 'capital_gain' | 'cash_flow'; // Forms of investment (capital gain or cash flow)
  realEstateType?: 'capital_gain' | 'cash_flow'; // (Deprecated) Specific to Real Estate
  cashflowYieldAnnual?: number; // Annual yield for cash flow real estate (%)
  cashflowTrackedInIncome?: boolean;
  isConverted?: boolean;       // If true, converted to active investment
  conversionMonth?: number;
  conversionYear?: number;
  realizedSavingInterest?: number; // realized saving interest when converted/settled early (VND Million)
  bankName?: string; // Tên ngân hàng nếu gửi tiết kiệm chờ phân bổ
  quantity?: number; // Số lượng (cổ phiếu, lượng vàng, coin...)
  purchasePrice?: number; // Đơn giá mua thực tế (VND)
  notes?: string;
}

export interface DealCashflowEvent {
  id: string;
  month: number;
  year: number;
  amount: number; // Tiền mặt hoặc Quy đổi giá trị cổ phiếu
  type: 'cash_dividend' | 'stock_dividend';
  note?: string;
}

export interface WithdrawalEvent {
  id: string;
  month: number;
  year: number;
  amount: number; // Số tiền gốc rút
  realizedInterest?: number; // Lãi thực nhận (không kỳ hạn) - dùng cho Savings
  realizedProfit?: number; // Lãi thực nhận - dùng cho Đầu tư
  note?: string;
  eventId?: string; // ID của LifeEvent sinh ra từ khoản rút này (nếu có) để phục vụ việc Hoàn tác (Undo)
  createdBy?: string;
  createdAt?: string;
}

export interface SavingsDeposit {
  id: string;
  name: string;                          // VD: "Tiết kiệm Vietcombank 12T"
  principal: number;                     // Số tiền gốc (triệu VND)
  monthlyContribution?: number;          // Góp thêm định kỳ (triệu VND)
  interestRateAnnual: number;            // Lãi suất %/năm
  termMonths: number;                    // Kì hạn (3, 6, 12, 24...)
  startMonth: number;
  startYear: number;
  pool: 'planned' | 'idle' | 'saving' | 'liquidity' | 'unallocated';             // Thuộc phần tiền nào
  status: 'active' | 'matured' | 'settled_early'; // matured = đáo hạn, settled_early = tất toán trước kì hạn
  settledMonth?: number;
  settledYear?: number;
  realizedInterest?: number;
  withdrawals?: WithdrawalEvent[];
  notes?: string;
}

export interface SinkingFund {
  id: string;
  name: string; // VD: Quỹ mua chung cư
  fundType?: 'investment' | 'debt_prep' | 'lifestyle_savings' | 'expense_surplus' | 'savings';
  targetScreen?: 'life_stages' | 'portfolio' | 'savings' | 'reserves';
  fundGroup?: string; // Tên nhóm quỹ hoặc hashtag
  depositBank?: string; // Ngân hàng gửi tiền
  sourceOfFund?: FundingSourceId | string;
  targetAssetType: 'fx_reserve_usd' | 'gold' | 'real_estate' | 'stocks' | 'crypto';
  targetAmount: number; // Mục tiêu cần đạt (VD: 2000 triệu VND)
  
  initialDeposit: number; // Nộp gốc ban đầu (nếu có sẵn 1 ít)
  monthlyContribution: number; // Nộp định kỳ hàng tháng từ dòng tiền dư (VD: 20 triệu/tháng)
  interestRateAnnual: number; // Lãi suất tiết kiệm (VD: 5.5%/năm)
  termMonths?: number; // Kỳ hạn gửi (VD: 1, 3, 6, 12 tháng)
  
  startMonth: number;
  startYear: number;
  
  status: 'active' | 'disbursed'; // Đang tích lũy hoặc Đã giải ngân thành thương vụ
  disbursedMonth?: number;
  disbursedYear?: number;
  withdrawals?: WithdrawalEvent[];
  rolloverStrategy?: 'principal_and_interest' | 'principal_only' | 'none' | 'return_to_source';
  periodConfigs?: Record<string, { termMonths?: number; interestRateAnnual?: number; contribution?: number; depositBank?: string; rolloverStrategy?: 'principal_and_interest' | 'principal_only' | 'none' | 'return_to_source' }>;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface DebtLiability {
  id: string;
  name: string; // VD: Vay mua nhà, Vay mua xe
  type: 'mortgage' | 'auto' | 'consumer' | 'business';
  principal: number; // Dư nợ gốc ban đầu
  interestRateAnnual: number; // Lãi suất %/năm
  termMonths: number; // Thời gian vay
  startMonth: number;
  startYear: number;
  status: 'active' | 'settled';
  paymentSource?: 'debt_reserve' | 'cashflow' | string; // Nguồn tiền thanh toán hàng tháng
  notes?: string;
}

export interface FundTransfer {
  id: string;
  month: number;
  year: number;
  amount: number; // Số tiền (triệu VND)
  sourceType: 'cashflow' | 'savings' | 'sinking_fund' | 'investment' | 'life_event' | 'pool';
  sourceId?: string; // ID của nguồn nếu có (ví dụ ID sổ tiết kiệm)
  destinationType: 'cashflow' | 'savings' | 'sinking_fund' | 'investment' | 'debt';
  destinationId?: string; // ID của đích nếu có (ví dụ ID thương vụ đầu tư)
  note?: string;
  createdAt: number; // timestamp
}

export interface InsurancePolicy {
  id: string;
  type: 'social' | 'life' | 'non_life' | 'vehicle' | 'health';
  provider: string; // e.g., BHXH VN, Prudential, AIA, Bảo Việt
  policyNumber: string; // Mã hợp đồng / Số sổ
  insuredPerson: string; // Người/Tài sản được bảo hiểm
  premium: number; // Phí đóng (VNĐ)
  paymentFrequency: 'monthly' | 'yearly' | 'one_time';
  status: 'active' | 'expired' | 'pending';
  notes?: string;
}

export interface LifestyleAsset {
  id: string;
  name: string; // Tên tiêu sản (VD: Ô tô VinFast, MacBook Pro)
  type: 'vehicle' | 'electronics' | 'furniture' | 'other';
  purchasePrice: number; // Giá mua (triệu VND)
  purchaseMonth: number;
  purchaseYear: number;
  depreciationRateAnnual: number; // Tỷ lệ khấu hao (%/năm, VD: 10%)
  maintenanceCostMonthly: number; // Chi phí nuôi/bảo dưỡng hàng tháng (triệu VND)
  status: 'active' | 'sold';
  soldMonth?: number;
  soldYear?: number;
  soldPrice?: number;
  notes?: string;
}

export interface SystemActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  module: string;
  description: string;
}

export interface AppState {
  profile: FamilyProfile;
  incomeCategories?: IncomeCategory[];
  incomeSchedule: IncomeScheduleItem[];
  budgetSchedule: import('./budget').BudgetRatioScheduleItem[];
  expenseSchedule: import('./budget').ExpenseScheduleItem[];
  lifeStages: LifeStage[];
  lifeEvents: LifeEvent[];
  assets: AssetConfig[];
  assumptions: Assumptions;
  investmentDeals?: InvestmentDeal[];
  savingsDeposits?: SavingsDeposit[];
  sinkingFunds?: SinkingFund[];
  debts?: DebtLiability[];
  fundTransfers?: FundTransfer[];
  insurancePolicies?: InsurancePolicy[];
  lifestyleAssets?: LifestyleAsset[];
  projectionAdjustments?: import('./projection').ProjectionAdjustmentRecord[];
  resolvedMonthlyDb?: ResolvedMonthlyDbItem[];
  resolvedMonthlyDbMap?: Record<string, ResolvedMonthlyDbItem>;
  toolConfigs?: Record<string, any>;
  systemLogs?: SystemActivityLog[];
  familyDecisions?: FamilyDecisionRecord[];
}

export interface PersistedAppState {
  schemaVersion: number;
  updatedAt: string;
  lastUpdatedBy?: string;
  revision?: number;
  data: AppState;
}

export interface DecisionOption {
  id: string;
  name: string;
  description: string;
  pros: string[];
  cons: string[];
  costEstimate: number; // triệu VNĐ
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  reversibility: 'easy' | 'moderate' | 'difficult' | 'irreversible';
  score: number; // 0 - 100
}

export interface FamilyDecisionRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  category: 'investment' | 'property' | 'lifestyle' | 'education' | 'career' | 'relatives' | 'dispute_resolution';
  contextType: 'clear' | 'complicated' | 'complex' | 'chaotic';
  
  // Thông tin người khởi tạo & cập nhật
  createdBy?: 'husband' | 'wife';
  createdByName?: string;
  lastUpdatedBy?: 'husband' | 'wife';

  // Quan điểm 2 vợ chồng
  husbandPerspective: {
    wants: string;
    concerns: string;
    targetOutcome: string;
  };
  wifePerspective: {
    wants: string;
    concerns: string;
    targetOutcome: string;
  };

  // Kỷ luật Bằng chứng & Dữ liệu
  evidenceItems: {
    type: 'FACT' | 'CALCULATION' | 'ASSUMPTION' | 'EMOTIONAL_CONCERN';
    content: string;
  }[];

  // 5 Lăng kính Phân tích & Phản biện
  perspectives: {
    analystView: string;      // Con số, dòng tiền thực tế
    skepticView: string;      // Rủi ro xấu nhất, điểm mù
    strategistView: string;   // Tiềm năng, cơ hội bứt phá
    mediatorView: string;     // Hòa giải, dung hòa cảm xúc vợ chồng
  };

  // Tâm thư đồng thuận & lời nhắn gửi từ Gemini AI
  tenderLetter?: string;

  // 3 Lựa chọn
  options: DecisionOption[];
  chosenOptionId?: string;
  chosenRationale?: string;

  // Nội dung chốt lưu lại (Final Consensus Resolution)
  finalResolution?: {
    agreedOptionId?: string;
    agreedOptionName?: string;
    agreedSummary: string; // Nội dung chốt là gì
    keyCommitments: string[]; // Các cam kết then chốt
    guardrails: string; // Hàng rào an toàn & điểm dừng
    agreedAt: string; // Ngày chốt
    agreedBy: string; // Người duyệt/ký
    executor: string; // Người thực thi
    reviewDate: string; // Mốc ngồi lại kiểm tra
  };

  // Quyết định & Thực thi (RAPID + OODA)
  governance: {
    decider: 'husband' | 'wife' | 'both';
    approver: string;
    executor: string;
    reviewDate: string; // YYYY-MM-DD
    guardrails: string; // Giới hạn rủi ro/điểm cắt lỗ
  };

  // Scorecard Đánh giá chất lượng (100đ)
  qualityScore: {
    problemFraming: number; // /10
    evidenceTraceability: number; // /20
    dataIntegrity: number; // /15
    criticalThinking: number; // /15
    decisionQuality: number; // /15
    executionGuardrails: number; // /10
    communicationFairness: number; // /10
    safetyPrivacy: number; // /5
    total: number;
    verdict: 'APPROVED' | 'NEEDS_REVISION' | 'PROCEED_WITH_CAUTION';
  };

  status: 'initiated' | 'discussing' | 'agreed' | 'draft' | 'analyzing' | 'decided' | 'reviewing' | 'completed';
}
