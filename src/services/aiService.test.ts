import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  DEFAULT_ASSETS,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_BUDGET_SCHEDULE,
  DEFAULT_FAMILY_PROFILE,
  DEFAULT_INCOME_CATEGORIES,
} from '../data/defaultInputs';
import { generateResolvedMonthlyDb } from '../engines/databaseResolver';
import type { AppState } from '../types/finance';
import type { BudgetRatioScheduleItem } from '../types/budget';

const mockGenerateContent = vi.fn();
const mockSendMessage = vi.fn();
const mockStartChat = vi.fn(() => ({
  sendMessage: mockSendMessage,
}));
const mockGetGenerativeModel = vi.fn(() => ({
  generateContent: mockGenerateContent,
  startChat: mockStartChat,
}));

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: class MockGoogleGenerativeAI {
    getGenerativeModel = mockGetGenerativeModel;
  },
}));

import {
  analyzeAllocationOffline,
  buildSystemContext,
  generateGeminiContentWithFallback,
  getActiveGeminiApiKey,
  sanitizeGeminiHistory,
  sendChatMessage,
} from './aiService';

const createTestState = (): AppState => {
  const profile = {
    ...DEFAULT_FAMILY_PROFILE,
    planningStartMonth: 11,
    planningStartYear: 2026,
    planningEndMonth: 12,
    planningEndYear: 2028,
    husbandName: 'Hoài Phước',
    wifeName: 'Diệu Hồng',
    startingCapital: 0,
  };

  const budgetSchedule: BudgetRatioScheduleItem[] = [
    ...DEFAULT_BUDGET_SCHEDULE,
    {
      id: 'sched-t11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      ratios: [],
      rootGroups: [
        {
          id: 'group_housing_11',
          groupId: 'housing_basic',
          name: 'Chi tiêu cần thiết',
          classification: 'expense',
          ratioPercent: 20,
          isActive: true,
          children: [
            {
              id: 'item_rent_2026',
              name: 'Thuê nhà & Sinh hoạt cố định',
              ratioPercent: 10,
              isActive: true,
            },
          ],
        },
        {
          id: 'group_invest_11',
          groupId: 'future_investing',
          name: 'Đầu tư tăng trưởng',
          classification: 'investment',
          ratioPercent: 60,
          isActive: true,
          children: [],
        },
        {
          id: 'group_saving_11',
          groupId: 'saving_goals',
          name: 'Tiết kiệm mục tiêu',
          classification: 'savings',
          ratioPercent: 20,
          isActive: true,
          children: [],
        },
      ],
    } as unknown as BudgetRatioScheduleItem,
  ];

  // Income differs dramatically between T11/2026 (464.42 triệu) and T12/2028 (55 triệu)
  // to verify buildSystemContext does NOT leak tail projection rows into current observation context.
  const incomeSchedule = [
    {
      id: 'inc-2026-11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      incomeMonthly: 464.42,
      note: 'Thu nhập tháng 11/2026',
    },
    {
      id: 'inc-2027-01',
      effectiveMonth: 1,
      effectiveYear: 2027,
      incomeMonthly: 55,
      note: 'Thu nhập giai đoạn sau',
    },
  ];

  const expenseSchedule = [
    {
      id: 'exp-2026-11',
      effectiveMonth: 11,
      effectiveYear: 2026,
      endMonth: 11,
      endYear: 2026,
      categories: {
        item_rent_2026: 49.36,
      },
      note: 'Chi tiêu thực tế tháng 11/2026',
    },
    {
      id: 'exp-2027-01',
      effectiveMonth: 1,
      effectiveYear: 2027,
      categories: {
        item_rent_2026: 48.34,
      },
      note: 'Chi tiêu dự kiến 2027+',
    },
  ];

  const resolved = generateResolvedMonthlyDb(
    profile,
    incomeSchedule,
    budgetSchedule,
    expenseSchedule,
    DEFAULT_ASSETS,
    DEFAULT_ASSUMPTIONS,
    []
  );

  return {
    profile,
    incomeCategories: DEFAULT_INCOME_CATEGORIES,
    incomeSchedule,
    budgetSchedule,
    expenseSchedule,
    lifeStages: [],
    lifeEvents: [],
    assets: DEFAULT_ASSETS,
    assumptions: DEFAULT_ASSUMPTIONS,
    investmentDeals: [],
    savingsDeposits: [],
    sinkingFunds: [
      {
        id: 'sf_baby',
        name: 'Quỹ Sinh Con 2027',
        targetAssetType: 'fx_reserve_usd',
        targetAmount: 100,
        initialDeposit: 40,
        monthlyContribution: 10,
        interestRateAnnual: 5,
        termMonths: 3,
        startMonth: 10,
        startYear: 2026,
        status: 'active',
      },
    ],
    debts: [],
    fundTransfers: [],
    insurancePolicies: [],
    lifestyleAssets: [],
    toolConfigs: {},
    systemLogs: [],
    resolvedMonthlyDb: resolved.list,
    resolvedMonthlyDbMap: resolved.map,
  };
};

describe('aiService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.removeItem('gemini_api_key');
  });

  describe('buildSystemContext', () => {
    it('grounds numbers in selectedPeriodKey (T11/2026) instead of tail projection slice', () => {
      const state = createTestState();
      const prompt = buildSystemContext(state, false, '2026-11');

      expect(prompt).toContain('Tháng 11/2026 (2026-11)');
      expect(prompt).toContain('464.42 triệu');
      expect(prompt).toContain('49.36 triệu');
      expect(prompt).toContain('415.06 triệu');
      expect(prompt).toContain('Thuê nhà & Sinh hoạt cố định (Chi tiêu cần thiết): Thực chi 49.36 triệu');
      expect(prompt).toContain('[KỲ ĐANG XEM]');

      const historyBlock = prompt
        .split('2. LỊCH SỬ DÒNG TIỀN CÁC THÁNG GẦN ĐÂY')[1]
        .split('3. DỰ PHÓNG')[0];
      expect(historyBlock).toContain('Tháng 11/2026 (2026-11) [KỲ ĐANG XEM]');
      expect(historyBlock).not.toContain('2028');
    });

    it('computes sinking fund simulated balance at observation period', () => {
      const state = createTestState();
      const prompt = buildSystemContext(state, false, '2026-11');
      expect(prompt).toContain('Quỹ Sinh Con 2027 (Đang tích lũy): Hiện có 60');
    });

    it('switches internet policy flag between OFFLINE and ONLINE modes', () => {
      const state = createTestState();
      expect(buildSystemContext(state, false, '2026-11')).toContain('[OFFLINE - KHÔNG CÓ INTERNET]');
      expect(buildSystemContext(state, true, '2026-11')).toContain('[ONLINE - CÓ INTERNET]');
    });
  });

  describe('sanitizeGeminiHistory', () => {
    it('drops leading model messages, merges duplicate roles, and ends with model role', () => {
      const sanitized = sanitizeGeminiHistory([
        { role: 'model', parts: [{ text: 'Lời chào ban đầu' }] },
        { role: 'user', parts: [{ text: 'Câu hỏi 1' }] },
        { role: 'user', parts: [{ text: 'Bổ sung 1' }] },
        { role: 'model', parts: [{ text: 'Trả lời 1' }] },
        { role: 'user', parts: [{ text: 'Câu hỏi chưa trả lời' }] },
      ]);

      expect(sanitized).toEqual([
        { role: 'user', parts: [{ text: 'Câu hỏi 1\nBổ sung 1' }] },
        { role: 'model', parts: [{ text: 'Trả lời 1' }] },
      ]);
    });

    it('returns empty array when no user turns exist', () => {
      expect(
        sanitizeGeminiHistory([{ role: 'model', parts: [{ text: 'Chỉ có bot' }] }])
      ).toEqual([]);
    });
  });

  describe('getActiveGeminiApiKey', () => {
    it('prefers trimmed localStorage key when stored', () => {
      window.localStorage.setItem('gemini_api_key', 'AIzaLocalTestKey');
      expect(getActiveGeminiApiKey()).toBe('AIzaLocalTestKey');
    });
  });

  describe('sendChatMessage and model fallback', () => {
    it('throws readable error if API key is missing', async () => {
      await expect(
        sendChatMessage('', 'Xin chào', [], createTestState(), false, '2026-11')
      ).rejects.toThrow(/Chưa cấu hình Gemini API Key/i);
    });

    it('injects selectedPeriodKey into systemInstruction and falls back across candidate models', async () => {
      const state = createTestState();
      mockSendMessage
        .mockRejectedValueOnce(new Error('503 overloaded'))
        .mockResolvedValueOnce({
          response: {
            text: () => 'Tổng thu nhập tháng 11/2026 là 464.42 triệu.\n[GỢI Ý TIẾP THEO]\n- Chi tiết?',
          },
        });

      const reply = await sendChatMessage(
        'test-key',
        'Tóm tắt tháng này?',
        [{ role: 'model', parts: [{ text: 'Chào hai bạn' }] }],
        state,
        false,
        '2026-11'
      );

      expect(reply).toContain('464.42 triệu');
      expect(mockGetGenerativeModel).toHaveBeenCalledTimes(2);
      const firstCallConfig = (mockGetGenerativeModel.mock.calls as unknown[][])[0][0] as {
        systemInstruction: string;
      };
      expect(firstCallConfig.systemInstruction).toContain('Tháng 11/2026 (2026-11)');
      expect(mockStartChat).toHaveBeenCalledWith(
        expect.objectContaining({
          history: [],
        })
      );
    });

    it('appends verified search grounding URLs when Google Search succeeds', async () => {
      const state = createTestState();
      mockSendMessage.mockResolvedValueOnce({
        response: {
          text: () => 'Giá vàng tham khảo từ nguồn tin.',
          candidates: [
            {
              groundingMetadata: {
                groundingChunks: [
                  { web: { uri: 'https://24hmoney.vn/gia-vang' } },
                  { web: { uri: 'https://24hmoney.vn/gia-vang' } },
                ],
              },
            },
          ],
        },
      });

      const reply = await sendChatMessage(
        'test-key',
        'Giá vàng hôm nay?',
        [],
        state,
        true,
        '2026-11'
      );

      expect(reply).toContain('🌐 **Nguồn dữ liệu AI vừa tra cứu:**');
      expect(reply).toContain('https://24hmoney.vn/gia-vang');
    });

    it('throws error when generateGeminiContentWithFallback fails across all models', async () => {
      mockGenerateContent.mockRejectedValue(new Error('Invalid API key'));
      await expect(
        generateGeminiContentWithFallback('bad-key', 'system', 'prompt')
      ).rejects.toThrow(/Không thể kết nối Gemini API/);
    });
  });

  describe('analyzeAllocationOffline', () => {
    it('flags emergency liquidity reserve shortage and computes 4-pillar percentages summing to 100%', () => {
      const result = analyzeAllocationOffline({
        thu_nhap_du_phong: 80,
        goc_phan_bo: 80,
        cay_ngan_sach: [],
        chi_phi_hang_thang: 30,
        current_liquidity: 40, // < 30 * 3 = 90 triệu floor
      });

      const totalPercent =
        result.de_xuat_phan_bo.needs.percent +
        result.de_xuat_phan_bo.romance_family.percent +
        result.de_xuat_phan_bo.baby_reserve.percent +
        result.de_xuat_phan_bo.investment.percent;

      expect(totalPercent).toBeCloseTo(100, 5);
      expect(result.canh_bao.some((w) => w.tieu_de.includes('Quỹ Khẩn Cấp'))).toBe(true);
    });
  });
});
