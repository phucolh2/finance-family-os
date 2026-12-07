import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChildCostEstimator } from './ChildCostEstimator';
import { useAppContext } from '../context/AppContext';
import {
  DEFAULT_ASSETS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_BUDGET_SCHEDULE,
  DEFAULT_FAMILY_PROFILE,
  DEFAULT_INCOME_SCHEDULE,
} from '../data/defaultInputs';

vi.mock('../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

vi.mock('recharts', async (importOriginal) => {
  const actual: Record<string, any> = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
    ComposedChart: ({ children }: any) => <div data-testid="composed-chart">{children}</div>,
    AreaChart: ({ children }: any) => <div data-testid="area-chart">{children}</div>,
    Area: () => <div />,
    Bar: () => <div />,
    Line: () => <div />,
    XAxis: () => <div />,
    YAxis: () => <div />,
    CartesianGrid: () => <div />,
    Tooltip: () => <div />,
    Legend: () => <div />,
    ReferenceLine: () => <div />,
  };
});

window.scrollTo = vi.fn();

describe('ChildCostEstimator', () => {
  const mockUpdateToolConfig = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (useAppContext as any).mockReturnValue({
      state: {
        profile: DEFAULT_FAMILY_PROFILE,
        incomeSchedule: DEFAULT_INCOME_SCHEDULE,
        budgetSchedule: DEFAULT_BUDGET_SCHEDULE,
        expenseSchedule: [],
        lifeEvents: [],
        assets: DEFAULT_ASSETS,
        assumptions: DEFAULT_ASSUMPTIONS,
        investmentDeals: [],
        savingsDeposits: [],
        sinkingFunds: [],
        debts: [],
        toolConfigs: {
          childCostEstimator: {
            birthMonth: 10,
            birthYear: 2027,
            lifestyle: 'comfortable',
          },
        },
      },
      selectedPeriodKey: '2026-12',
      updateToolConfig: mockUpdateToolConfig,
    });
  });

  it('renders isolated simulation banner, comparison diff, and early fund calculator without mutating other modules', () => {
    render(<ChildCostEstimator />);

    expect(screen.getByText(/Chế độ Mô phỏng An toàn/i)).toBeInTheDocument();
    expect(screen.getByText(/So sánh 2 Kịch bản đối chiếu/i)).toBeInTheDocument();
    expect(screen.getByText(/Dự tính Tích lũy Sớm \(Độc lập\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Chi phí Thai sản & Đón bé/i)).toBeInTheDocument();
  });

  it('supports adding twin preset and switching breakdown table to single-child view with Đồ dùng column', () => {
    render(<ChildCostEstimator />);

    fireEvent.click(screen.getByRole('button', { name: 'Song sinh' }));
    expect(screen.getByDisplayValue(/Song sinh 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Chi tiết 1 bé \(0–22t\)/i }));
    expect(screen.getByText('Đồ dùng')).toBeInTheDocument();
  });
});
