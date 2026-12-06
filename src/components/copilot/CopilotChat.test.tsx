import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { CopilotChat } from './CopilotChat';
import * as aiService from '../../services/aiService';
import * as AppContext from '../../context/AppContext';
import type { AppState } from '../../types/finance';

const mockState = {
  profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng', startingCapital: 0 },
  incomeSchedule: [{ id: 'inc-1', effectiveMonth: 11, effectiveYear: 2026, incomeMonthly: 464.42 }],
  budgetSchedule: [],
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
} as unknown as AppState;

describe('CopilotChat', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.sessionStorage.clear();
    window.localStorage.clear();
    Element.prototype.scrollIntoView = vi.fn();

    vi.spyOn(AppContext, 'useAppContext').mockReturnValue({
      state: mockState,
      selectedPeriodKey: '2026-11',
    } as unknown as ReturnType<typeof AppContext.useAppContext>);
  });

  it('displays active period badge, sends selectedPeriodKey to sendChatMessage, and renders follow-ups', async () => {
    vi.spyOn(aiService, 'getActiveGeminiApiKey').mockReturnValue('test-gemini-key');
    const sendSpy = vi
      .spyOn(aiService, 'sendChatMessage')
      .mockResolvedValue(
        'Tổng thu nhập T11/2026 là **464.42 triệu**.\n\n[GỢI Ý TIẾP THEO]\n- Phân tích 4 trụ cột chi tiết?'
      );

    render(<CopilotChat activeTab="monthly_report" isOpen={true} onToggleOpen={vi.fn()} />);

    expect(screen.getByText('Đã đồng bộ số liệu kỳ 11/2026')).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Hỏi về chi tiêu/i);
    fireEvent.change(input, { target: { value: 'Tóm tắt tháng 11' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        'test-gemini-key',
        'Tóm tắt tháng 11',
        expect.any(Array),
        mockState,
        false,
        '2026-11'
      );
    });

    await waitFor(() => {
      expect(screen.getByText(/464.42 triệu/)).toBeInTheDocument();
      expect(screen.queryByText(/\[GỢI Ý TIẾP THEO\]/)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Phân tích 4 trụ cột chi tiết\?/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Phân tích 4 trụ cột chi tiết\?/i }));
    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('prompts for localStorage Gemini key when unconfigured and saves it cleanly', () => {
    vi.spyOn(aiService, 'getActiveGeminiApiKey').mockReturnValue('');

    render(<CopilotChat activeTab="dashboard" isOpen={true} onToggleOpen={vi.fn()} />);

    expect(screen.getByText(/Chưa cấu hình Gemini API Key/i)).toBeInTheDocument();
    const keyInput = screen.getByPlaceholderText(/Dán Gemini API Key/i);
    fireEvent.change(keyInput, { target: { value: 'AIzaUserCustomKey' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu Key/i }));

    expect(window.localStorage.getItem('gemini_api_key')).toBe('AIzaUserCustomKey');
    expect(screen.queryByText(/Chưa cấu hình Gemini API Key/i)).not.toBeInTheDocument();
  });

  it('shows friendly error message on API rejection and clears history when confirmed', async () => {
    vi.spyOn(aiService, 'getActiveGeminiApiKey').mockReturnValue('test-gemini-key');
    vi.spyOn(aiService, 'sendChatMessage').mockRejectedValue(new Error('Quota exceeded'));
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(<CopilotChat activeTab="dashboard" isOpen={true} onToggleOpen={vi.fn()} />);

    const input = screen.getByPlaceholderText(/Hỏi về chi tiêu/i);
    fireEvent.change(input, { target: { value: 'Tháng qua tiêu gì?' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/i }));

    await waitFor(() => {
      expect(screen.getByText(/Quota exceeded/)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle(/Làm mới cuộc trò chuyện/i));
    expect(screen.getByText(/Đã làm mới cuộc trò chuyện/i)).toBeInTheDocument();
  });
});
