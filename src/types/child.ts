export type ChildLifestyle = 'basic' | 'comfortable' | 'premium' | 'international';

export interface ChildProfileConfig {
  id: string;
  name: string;
  birthMonth: number;
  birthYear: number;
}

export interface MaternityShockConfig {
  enabled: boolean;
  prenatalAndDeliveryCost: number; // Chi phí khám thai & gói sinh (triệu / bé)
  newbornSetupCost: number; // Sắm đồ sơ sinh, nôi cũi, xe đẩy (triệu / lần sinh)
  insuranceAndSocialBenefit: number; // BHXH thai sản & bảo hiểm bù (triệu / bé)
}

export interface ChildCostOutput {
  isActive: boolean;
  childAge?: number;
  food: number;
  education: number;
  englishSkills: number;
  healthcare: number;
  clothesSupplies: number;
  travelExperience: number;
  universityFund: number;
  postGradSupport: number;
  totalMonthly: number;
  totalYearly: number;
  notes: string[];
}

export interface MultiChildYearlyPoint {
  year: number;
  activeChildrenCount: number;
  childrenAgesSummary: string;
  maternityNetShock: number;
  recurringMonthly: number;
  peakMonthlyInYear: number;
  recurringYearly: number;
  totalYearlyWithShock: number;
  foodYearly: number;
  educationYearly: number;
  healthAndSuppliesYearly: number;
  experienceAndPostGradYearly: number;
}

export interface EarlyFundPlanOutput {
  targetAmount: number;
  yearsUntilTarget: number;
  monthsUntilTarget: number;
  monthlyRequired: number;
  totalPrincipalContributed: number;
  projectedInterestEarned: number;
}
