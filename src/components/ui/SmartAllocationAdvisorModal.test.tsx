import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SmartAllocationAdvisorModal } from './SmartAllocationAdvisorModal';
import * as aiService from '../../services/aiService';
import * as AppContext from '../../context/AppContext';
import type { AllocationSnapshot } from '../../engines/SmartAllocationAdvisor';
import type { AppState } from '../../types/finance';

const mockAppState = {
  profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng', startingCapital: 0 },
  incomeSchedule: [{ id: 'inc-1', effectiveMonth: 11, effectiveYear: 2026, incomeMonthly: 80 }],
  budgetSchedule: [
    {
      id: 'b-1',
      effectiveMonth: 11,
      effectiveYear: 2026,
      ratios: [],
      rootGroups: [
        {
          id: 'group_housing_basic',
          groupId: 'housing_basic',
          name: 'Chi tiêu cần thiết',
          classification: 'expense',
          ratioPercent: 50,
          isActive: true,
          children: [],
        },
      ],
    },
  ],
  expenseSchedule: [],
  lifeEvents: [],
  assets: [],
  assumptions: {
    generalInflationRateAnnual: 4,
    educationInflationRateAnnual: 6,
    medicalInflationRateAnnual: 6,
    investmentYieldExpectationAnnual: 10,
    savingsInterestRateAnnual: 6,
  },
  investmentDeals: [],
  savingsDeposits: [],
  sinkingFunds: [],
  debts: [],
  fundTransfers: [],
  insurancePolicies: [],
  lifestyleAssets: [],
  resolvedMonthlyDb: [],
  resolvedMonthlyDbMap: {
    '2026-11': { periodKey: '2026-11', month: 11, year: 2026, income: 80 },
  },
} as unknown as AppState;

const mockSnapshot = {
  appState: mockAppState,
  currentPeriodKey: '2026-11',
  housingBasicAvgExpense: 25,
  avgIncomeMonthly: 80,
  avgExpenseMonthly: 25,
  surplusMonthly: 55,
  liquidityTotal: 120,
} as unknown as AllocationSnapshot;

describe('SmartAllocationAdvisorModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();

    vi.spyOn(AppContext, 'useAppContext').mockReturnValue({
      state: mockAppState,
      updateBudgetScheduleItem: vi.fn(),
      addLifeEvent: vi.fn(),
      pushSystemLog: vi.fn(),
    } as unknown as ReturnType<typeof AppContext.useAppContext>);
  });

  it('runs offline Smart Engine analysis and forwards currentPeriodKey to Gemini advisor', async () => {
    vi.spyOn(aiService, 'getActiveGeminiApiKey').mockReturnValue('test-gemini-key');
    const budgetGeminiSpy = vi
      .spyOn(aiService, 'analyzeBudgetWithGemini')
      .mockResolvedValue('Phân tích Gemini AI chuẩn kỳ 11/2026.');

    render(
      <SmartAllocationAdvisorModal
        isOpen={true}
        onClose={vi.fn()}
        snapshot={mockSnapshot}
      />
    );

    expect(screen.getByText(/Tháng 11\/2026/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Phân Tích/i }));

    await waitFor(() => {
      expect(budgetGeminiSpy).toHaveBeenCalledWith(
        'test-gemini-key',
        mockAppState,
        80,
        expect.any(String),
        '2026-11'
      );
      expect(screen.getByText(/Cơ Cấu 4 Trụ Cột Tối Ưu/i)).toBeInTheDocument();
      expect(screen.getByText(/Phân tích Gemini AI chuẩn kỳ 11\/2026\./)).toBeInTheDocument();
    });
  });

  it('switches to big-expense financing tab cleanly', () => {
    vi.spyOn(aiService, 'getActiveGeminiApiKey').mockReturnValue('');

    render(
      <SmartAllocationAdvisorModal
        isOpen={true}
        onClose={vi.fn()}
        snapshot={mockSnapshot}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Trả Góp Khoản Chi Lớn/i }));
    expect(screen.getByText(/Tên khoản chi dự kiến \*/i)).toBeInTheDocument();
    expect(screen.getByText(/Tổng giá trị khoản chi/i)).toBeInTheDocument();
  });
});
