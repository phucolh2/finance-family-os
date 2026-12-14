import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BudgetDonutChart } from './BudgetDonutChart';
import type { BudgetTreeNode } from '../../types/budget';
import { BUDGET_PILLARS } from '../../constants/pillars';

vi.mock('recharts', async (importOriginal) => {
  const actual: Record<string, any> = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
    PieChart: ({ children }: any) => <div data-testid="pie-chart">{children}</div>,
    Pie: ({ children, data }: any) => (
      <div data-testid="pie-data" data-colors={JSON.stringify((data || []).map((d: any) => d.color))}>
        {children}
      </div>
    ),
    Cell: () => <div />,
    Tooltip: () => <div />,
  };
});

const makeGroup = (
  id: string,
  name: string,
  ratioPercent: number,
  classification: BudgetTreeNode['classification']
): BudgetTreeNode => ({
  id,
  parentId: null,
  level: 0,
  nodeType: 'group',
  groupId: id,
  name,
  ratioPercent,
  isActive: true,
  sortOrder: 1,
  classification,
  children: [],
});

describe('BudgetDonutChart', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('assigns distinct high-contrast colors to groups even within the same classification', () => {
    const groups: BudgetTreeNode[] = [
      makeGroup('g1', 'Chi phí không cần thiết', 49.3, 'expense'),
      makeGroup('g2', 'Chi tiêu cần thiết', 35.2, 'expense'),
      makeGroup('g3', 'Kết nối & Yêu thương', 6.9, 'expense'),
      makeGroup('g4', 'Các em bé đáng ghét', 5.2, 'expense'),
      makeGroup('g5', 'Tiết kiệm', 3.4, 'savings'),
    ];

    render(<BudgetDonutChart rootGroups={groups} income={59} />);

    const pieDataEl = screen.getByTestId('pie-data');
    const colors: string[] = JSON.parse(pieDataEl.getAttribute('data-colors') || '[]');
    expect(colors).toHaveLength(5);
    expect(new Set(colors).size).toBe(5);
    // Top 2 expense slices must have cleanly separated hues (not 2 similar red/pink shades)
    expect(colors[0]).not.toBe(colors[1]);
  });

  it('switches to 4 Pillars view using standard BUDGET_PILLARS colors', () => {
    const groups: BudgetTreeNode[] = [
      makeGroup('g1', 'Chi phí', 50, 'expense'),
      makeGroup('g2', 'Đầu tư', 20, 'investment'),
      makeGroup('g3', 'Tiết kiệm', 20, 'savings'),
      makeGroup('g4', 'Dự phòng', 10, undefined),
    ];

    render(<BudgetDonutChart rootGroups={groups} income={100} />);
    fireEvent.click(screen.getByRole('button', { name: '4 Trụ cột' }));

    const pieDataEl = screen.getByTestId('pie-data');
    const colors: string[] = JSON.parse(pieDataEl.getAttribute('data-colors') || '[]');
    expect(colors).toEqual([
      BUDGET_PILLARS.expense.colorHex,
      BUDGET_PILLARS.savings.colorHex,
      BUDGET_PILLARS.investment.colorHex,
      BUDGET_PILLARS.debt_reserve.colorHex,
    ]);
  });

  it('keeps fixed amounts constant when income increases and displays report % dynamically', () => {
    const groups: BudgetTreeNode[] = [
      { ...makeGroup('g1', 'Chi tiêu cần thiết', 53.82, 'expense'), fixedAmount: 29.603 },
      { ...makeGroup('g2', 'Kết nối & Yêu thương', 13.81, 'expense'), fixedAmount: 7.594 },
    ];

    render(<BudgetDonutChart rootGroups={groups} income={100} />);

    expect(screen.getByText('29.603 triệu')).toBeInTheDocument();
    expect(screen.getByText('29.6%')).toBeInTheDocument();
    expect(screen.getByText('7.594 triệu')).toBeInTheDocument();
    expect(screen.getByText('7.6%')).toBeInTheDocument();
  });
});
