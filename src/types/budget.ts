import type { LifecycleProps } from './ledger';

export type BudgetMainGroupId = string;

export type BudgetGroup = string;

export type BudgetRuleType = 'percent' | 'fixed' | 'capped' | 'event_based';

export interface BudgetRatio {
  categoryId: string;
  categoryName: string;
  group: BudgetGroup;
  ratioPercent: number; // e.g. 29 for 29%
  ruleType: BudgetRuleType;
  fixedAmountMonthly?: number;
  capMonthly?: number;
  capTotal?: number;
  inflationRateAnnual?: number;
  isActive: boolean;
}

export interface BudgetCategoryOutput {
  categoryId: string;
  categoryName: string;
  group: BudgetGroup;
  ratioPercent: number;
  amountMonthly: number;
  amountYearly: number;
  ruleType: BudgetRuleType;
  isActive: boolean;
  classification?: 'expense' | 'investment' | 'savings' | 'debt_reserve';
}

export interface MonthlyBudgetOutput {
  month: number;
  year: number;
  incomeMonthly: number;
  categories: BudgetCategoryOutput[];
  totalAllocatedMonthly: number;
  totalExpenseMonthly: number;
  investmentMonthly: number;
  savingMonthly: number;
  debtReserveMonthly: number;
  freeCashflowMonthly: number;
  deficitMonthly: number;
  warnings: string[];
}

import type { PillarId } from '../constants/pillars';

export interface BudgetTreeNode {
  id: string;
  parentId: string | null;
  level: 0 | 1 | 2;
  nodeType: 'group' | 'item' | 'subitem';
  groupId: BudgetMainGroupId;

  name: string;
  code?: string;
  note?: string;

  ratioPercent: number; // Tỷ lệ % (chỉ dùng cho report khi allocationMode === 'amount')
  fixedAmount?: number; // Số tiền tuyệt đối (triệu VND, 3 số lẻ) — làm tham chiếu cố định qua các tháng
  isActive: boolean;
  sortOrder: number;

  classification?: PillarId; // Dimension classification

  children?: BudgetTreeNode[];
}

export interface BudgetRatioScheduleItem extends Partial<LifecycleProps> {
  id: string;
  effectiveMonth: number;
  effectiveYear: number;
  note?: string;
  allocationBaseAmount?: number; // Tùy chọn: Hạn mức/Gốc ngân sách tham chiếu để tính % report
  allocationMode?: 'amount' | 'percent'; // 'amount': nhập & giữ cố định theo số tiền tuyệt đối; undefined/'percent': legacy
  
  rootGroups: BudgetTreeNode[];
  ratios?: BudgetRatio[]; // Keep this optional legacy field for backward compatibility/migration
}

export interface ExpenseScheduleItem {
  id: string;
  effectiveMonth: number;
  effectiveYear: number;
  endMonth?: number;
  endYear?: number;
  status?: 'active' | 'settled';
  note?: string;
  
  // Record of category IDs (groupId/itemId) and their actual spending amounts
  // For group totals, the key is just groupId. 
  // However, users input per item, so the key is mostly `${groupId}/${itemId}`
  categories: Record<string, number>; 
}
