import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BudgetHistory } from './BudgetHistory';
import { useAppContext } from '../context/AppContext';
import { DEFAULT_BUDGET_SCHEDULE, DEFAULT_FAMILY_PROFILE, DEFAULT_ASSETS, DEFAULT_ASSUMPTIONS } from '../data/defaultInputs';

// Mock dependencies
vi.mock('../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

// Mock ObservationControls if needed
vi.mock('../components/ui/ObservationControls', () => ({
  ObservationControls: () => <div data-testid="observation-controls" />,
}));

const mockAddBudgetScheduleItem = vi.fn();
const mockUpdateBudgetScheduleItem = vi.fn();
const mockDeleteBudgetScheduleItem = vi.fn();

const baseState = {
  profile: DEFAULT_FAMILY_PROFILE,
  assets: DEFAULT_ASSETS,
  assumptions: DEFAULT_ASSUMPTIONS,
  budgetSchedule: DEFAULT_BUDGET_SCHEDULE,
  incomeSchedule: [],
  lifeStages: [],
  lifeEvents: [],
  investmentDeals: [],
  savingsDeposits: [],
  sinkingFunds: [],
  debts: [],
  fundTransfers: [],
  expenseSchedule: [],
  resolvedMonthlyDb: [
    {
      periodKey: '2026-10',
      month: 10,
      year: 2026,
      income: 80,
      expense: 50,
      savings: 10,
      investment: 20,
    }
  ],
  resolvedMonthlyDbMap: {
    '2026-10': {
      periodKey: '2026-10',
      month: 10,
      year: 2026,
      income: 80,
      expense: 50,
      savings: 10,
      investment: 20,
    }
  }
};

describe('BudgetHistory Page', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders without crashing on default charts tab', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    expect(screen.getByText('Phân Bổ Ngân Sách')).toBeInTheDocument();
  });

  it('switches to editor tab when clicking "2. Biên tập Ngân sách"', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    const editorTabBtn = screen.getByText(/2. Biên tập Ngân sách/i);
    fireEvent.click(editorTabBtn);

    expect(screen.getAllByText(/Nhập theo/i).length).toBeGreaterThan(0);
  });

  it('defaults editor to absolute amount mode ("Số tiền (triệu)") with report-only % badge and allows saving partial budget', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    fireEvent.click(screen.getByText(/2. Biên tập Ngân sách/i));

    expect(screen.getByText('Số tiền (triệu)')).toBeInTheDocument();
    expect(screen.getByText('% chỉ để report')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ngàn đồng' })).not.toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Lưu thay đổi của mốc/i });
    expect(saveBtn).not.toBeDisabled();
    fireEvent.click(saveBtn);
    expect(mockUpdateBudgetScheduleItem).toHaveBeenCalledWith(
      expect.objectContaining({ allocationMode: 'amount' })
    );
  });

  it('handles empty budgetSchedule without crashing', () => {
    (useAppContext as any).mockReturnValue({
      state: {
        ...baseState,
        budgetSchedule: [],
      },
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: undefined,
    });

    expect(() => render(<BudgetHistory />)).not.toThrow();
  });

  it('handles undefined selectedPeriodKey without crashing', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: undefined,
    });

    render(<BudgetHistory />);
    expect(screen.getByText('Phân Bổ Ngân Sách')).toBeInTheDocument();
  });

  it('handles clicking AI Advisor button', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    fireEvent.click(screen.getByText(/2. Biên tập Ngân sách/i));

    const aiBtn = screen.getByText(/AI Gợi Ý Phân Bổ/i);
    fireEvent.click(aiBtn);
  });

  it('handles adding a new root group without crashing', () => {
    (useAppContext as any).mockReturnValue({
      state: baseState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    fireEvent.click(screen.getByText(/2. Biên tập Ngân sách/i));

    const addGroupBtn = screen.getByText(/Tạo nhóm phân bổ mới/i);
    fireEvent.click(addGroupBtn);

    expect(screen.getByText(/^Nhóm phân bổ mới$/i)).toBeInTheDocument();
  });

  it('handles legacy or unknown classifications gracefully without crashing', () => {
    const legacyState = {
      ...baseState,
      budgetSchedule: [
        {
          id: 'b_legacy',
          effectiveMonth: 10,
          effectiveYear: 2026,
          rootGroups: [
            {
              id: 'g_legacy',
              name: 'Nhóm cũ',
              ratioPercent: 100,
              isActive: true,
              sortOrder: 1,
              classification: 'saving', // legacy singular
              children: [
                {
                  id: 'item_legacy',
                  parentId: 'g_legacy',
                  name: 'Mục cũ',
                  ratioPercent: 100,
                  isActive: true,
                  classification: 'unknown_type' as any,
                }
              ]
            }
          ]
        }
      ]
    };

    (useAppContext as any).mockReturnValue({
      state: legacyState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    expect(() => render(<BudgetHistory />)).not.toThrow();

    // Switch to editor
    fireEvent.click(screen.getByText(/2. Biên tập Ngân sách/i));
    expect(screen.getByText(/Nhóm cũ/i)).toBeInTheDocument();
  });

  it('carries over previous entered fixedAmount verbatim when creating a next-month milestone even if target month income rises', () => {
    const fixedState = {
      ...baseState,
      budgetSchedule: [
        {
          id: 'b1',
          effectiveMonth: 10,
          effectiveYear: 2026,
          allocationMode: 'amount' as const,
          rootGroups: [
            {
              id: 'g1',
              parentId: null,
              level: 0 as const,
              nodeType: 'group' as const,
              groupId: 'housing_basic',
              name: 'Chi tiêu cần thiết',
              ratioPercent: 53.82,
              fixedAmount: 29.603,
              isActive: true,
              sortOrder: 1,
              classification: 'expense' as const,
            },
          ],
        },
      ],
      resolvedMonthlyDbMap: {
        ...baseState.resolvedMonthlyDbMap,
        '2026-10': { periodKey: '2026-10', month: 10, year: 2026, income: 55 } as any,
        '2027-01': { periodKey: '2027-01', month: 1, year: 2027, income: 100 } as any,
      },
    };

    (useAppContext as any).mockReturnValue({
      state: fixedState,
      addBudgetScheduleItem: mockAddBudgetScheduleItem,
      updateBudgetScheduleItem: mockUpdateBudgetScheduleItem,
      deleteBudgetScheduleItem: mockDeleteBudgetScheduleItem,
      selectedPeriodKey: '2026-10',
    });

    render(<BudgetHistory />);
    fireEvent.click(screen.getByText(/2. Biên tập Ngân sách/i));
    fireEvent.click(screen.getByTitle('Tạo mốc mới'));
    fireEvent.change(screen.getAllByLabelText(/Tháng hiệu lực/i)[0], { target: { value: '1' } });
    fireEvent.change(screen.getAllByLabelText(/Năm hiệu lực/i)[0], { target: { value: '2027' } });
    fireEvent.click(screen.getByRole('button', { name: /Khởi tạo phiên bản/i }));

    expect(mockAddBudgetScheduleItem).toHaveBeenCalledWith(
      expect.objectContaining({
        effectiveMonth: 1,
        effectiveYear: 2027,
        allocationMode: 'amount',
        rootGroups: [
          expect.objectContaining({
            id: 'g1',
            fixedAmount: 29.603,
          }),
        ],
      })
    );
  });
});
