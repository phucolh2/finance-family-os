import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ShareScreenshotModal } from './ShareScreenshotModal';
import { useAppContext } from '../../context/AppContext';
import { DEFAULT_ASSUMPTIONS, DEFAULT_FAMILY_PROFILE } from '../../data/defaultInputs';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

const mockState = {
  profile: {
    ...DEFAULT_FAMILY_PROFILE,
    husbandName: 'Hoài Phước',
    wifeName: 'Diệu Hồng',
    husbandMessenger: 'lhoaiphuoc',
    wifeMessenger: 'dieuhong',
  },
  assumptions: DEFAULT_ASSUMPTIONS,
  incomeSchedule: [],
  budgetSchedule: [],
  expenseSchedule: [],
  lifeEvents: [],
  assets: [],
  investmentDeals: [],
  savingsDeposits: [],
  sinkingFunds: [],
  fundTransfers: [],
  debts: [],
  lifeStages: [],
  projectionAdjustments: [],
  resolvedMonthlyDbMap: {
    '2026-12': {
      periodKey: '2026-12',
      month: 12,
      year: 2026,
      income: 85,
      expectedReturnAnnual: 8,
      budgetRatios: { expense: 0.5, investment: 0.25, saving: 0.15, debt_reserve: 0.1 },
      budgetAmounts: { expense: 42.5, investment: 21.25, saving: 12.75, debt_reserve: 8.5 },
      totalActualExpenseMonthly: 38.055,
    },
  },
};

describe('ShareScreenshotModal & CoupleDigestPoster', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem('family_active_actor', 'husband');
    (useAppContext as any).mockReturnValue({
      state: mockState,
      selectedPeriodKey: '2026-12',
    });
  });

  it('renders Couple Digest card with all 4 Pillars and partner Messenger hint', () => {
    render(
      <ShareScreenshotModal
        isOpen={true}
        sessionId={1}
        onClose={() => {}}
        options={{ defaultMode: 'couple_card' }}
      />
    );

    expect(screen.getByText(/Chụp & Gửi qua Messenger/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Diệu Hồng/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Tổng Kết Tài Chính Gia Đình')).toBeInTheDocument();
    // 4 Pillars compliance check
    expect(screen.getByText('1. Chi phí')).toBeInTheDocument();
    expect(screen.getByText('2. Đầu tư')).toBeInTheDocument();
    expect(screen.getByText('3. Tiết kiệm')).toBeInTheDocument();
    expect(screen.getByText('4. Dự phòng & Nợ')).toBeInTheDocument();
    expect(screen.getAllByText('38.055 triệu').length).toBeGreaterThan(0);
  });

  it('toggles privacy mask for Net Worth on the Couple Digest card', () => {
    render(
      <ShareScreenshotModal
        isOpen={true}
        sessionId={2}
        onClose={() => {}}
        options={{ defaultMode: 'couple_card' }}
      />
    );

    const togglePrivacy = screen.getByRole('button', { name: /Hiện Tài sản ròng/i });
    fireEvent.click(togglePrivacy);

    expect(screen.getByText('••••• (Đã che)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đang che Tài sản ròng/i })).toBeInTheDocument();
  });

  it('switches between Couple Digest Card tab and Current Screen capture tab', () => {
    render(
      <ShareScreenshotModal
        isOpen={true}
        sessionId={3}
        onClose={() => {}}
        options={{ defaultMode: 'couple_card' }}
      />
    );

    const screenTab = screen.getByRole('button', { name: /Chụp màn hình đang xem/i });
    fireEvent.click(screenTab);

    expect(screen.queryByText('Tổng Kết Tài Chính Gia Đình')).not.toBeInTheDocument();
  });

  it('copies text summary cleanly and shows accessible confirmation status', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextMock,
      },
    });

    render(
      <ShareScreenshotModal
        isOpen={true}
        sessionId={4}
        onClose={() => {}}
        options={{ defaultMode: 'couple_card' }}
      />
    );

    const copyTextBtn = screen.getByRole('button', { name: /Copy tóm tắt chữ/i });
    fireEvent.click(copyTextBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledTimes(1);
    });
    expect(writeTextMock.mock.calls[0][0]).toContain('38.055 triệu');
    expect(screen.getByRole('status')).toHaveTextContent(/Đã copy tóm tắt chữ/i);
  });
});
