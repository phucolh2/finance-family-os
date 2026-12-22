import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  parseGeminiReceiptJson,
  parseReceiptTextOffline,
  formatScannedReceiptToNote,
  scanReceiptImage,
} from './receiptScanner';
import { analyzeNoteMoney } from '../utils/noteMoneyParser';

const { mockRecognize, mockTerminate, mockCreateWorker, mockGenerateContent } = vi.hoisted(() => ({
  mockRecognize: vi.fn(),
  mockTerminate: vi.fn().mockResolvedValue(undefined),
  mockCreateWorker: vi.fn(),
  mockGenerateContent: vi.fn(),
}));

vi.mock('tesseract.js', () => ({
  createWorker: mockCreateWorker.mockResolvedValue({
    recognize: mockRecognize,
    terminate: mockTerminate,
  }),
}));

vi.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: vi.fn().mockImplementation(function () {
    return {
      getGenerativeModel: vi.fn().mockReturnValue({
        generateContent: mockGenerateContent,
      }),
    };
  }),
}));

describe('receiptScanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCreateWorker.mockResolvedValue({
      recognize: mockRecognize,
      terminate: mockTerminate,
    });
  });

  it('parses structured Gemini receipt JSON and produces double-count-safe note text', () => {
    const raw = `\`\`\`json
    {
      "docType": "receipt",
      "merchant": "WinMart+",
      "dateTime": "18:45 22/12/2026",
      "paymentMethod": "CK",
      "totalVnd": 271000,
      "items": [
        { "name": "Sữa tươi TH", "amountVnd": 85000 },
        { "name": "Thịt heo sạch", "amountVnd": 186000 }
      ]
    }
    \`\`\``;

    const parsed = parseGeminiReceiptJson(raw);
    expect(parsed.docType).toBe('receipt');
    expect(parsed.merchant).toBe('WinMart+');
    expect(parsed.totalMillion).toBe(0.271);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.formattedNote).toContain('🧾 WinMart+ (CK) · 18:45 22/12/2026: 0.271 triệu');
    expect(parsed.formattedNote).toContain('(trong đó: Sữa tươi TH 0.085 triệu, Thịt heo sạch 0.186 triệu)');

    // Verify noteMoneyParser does not double-count itemized sub-items
    const analysis = analyzeNoteMoney(parsed.formattedNote);
    expect(analysis.netMillion).toBe(0.271);
  });

  it('parses Vietnamese supermarket receipt text offline without needing API key', () => {
    const ocrText = `WINMART+ PHAN XICH LONG
    DT: 028 1234 5678
    Ngay: 22/12/2026 19:15
    Sua tuoi TH 85.000
    Thit heo sach 186.000
    Tong cong: 271.000 d
    Tien khach dua: 300.000
    Tien thua: 29.000`;

    const res = parseReceiptTextOffline(ocrText);
    expect(res.docType).toBe('receipt');
    expect(res.merchant).toContain('WINMART+');
    expect(res.dateTime).toBe('19:15 22/12/2026');
    expect(res.totalMillion).toBe(0.271);
    expect(analyzeNoteMoney(res.formattedNote).netMillion).toBe(0.271);
  });

  it('parses bank transfer screenshot text offline while ignoring account balance & ref numbers', () => {
    const bankOcrText = `Vietcombank
    Giao dich thanh cong
    So tien: 1,450,000 VND
    Nguoi nhan: NGUYEN THI A
    So tai khoan: 9876543210
    So du hien tai: 25,000,000 VND
    Thoi gian: 22/12/2026 20:10`;

    const res = parseReceiptTextOffline(bankOcrText);
    expect(res.docType).toBe('bank_transfer');
    expect(res.paymentMethod).toBe('CK');
    expect(res.dateTime).toBe('20:10 22/12/2026');
    expect(res.totalMillion).toBe(1.45);
    expect(analyzeNoteMoney(res.formattedNote).netMillion).toBe(1.45);
  });

  it('formats single-line receipt note cleanly when no sub-items exist', () => {
    const text = formatScannedReceiptToNote({
      docType: 'bank_transfer',
      merchant: 'MBBank · Tiền điện',
      dateTime: '10:00 22/12/2026',
      paymentMethod: 'CK',
      totalMillion: 2,
      items: [],
    });
    expect(text).toBe('🏦 MBBank · Tiền điện (CK) · 10:00 22/12/2026: 2 triệu');
  });

  it('falls back cleanly to free Offline OCR when Gemini fails during scanReceiptImage', async () => {
    // Mock browser Image/Canvas APIs for prepareReceiptImage in JSDOM
    const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-receipt');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const getCtxSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
    const toDataUrlSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/jpeg;base64,MOCKDATA');
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => {
        cb(new Blob(['img'], { type: 'image/jpeg' }));
      });

    class MockImage {
      width = 800;
      height = 600;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => {
          this.onload?.();
        }, 0);
      }
    }
    vi.stubGlobal('Image', MockImage);

    mockGenerateContent.mockRejectedValue(new Error('429 Quota exceeded'));
    mockRecognize.mockResolvedValue({
      data: { text: 'HIGHLANDS COFFEE\n22/12/2026 09:30\nTong cong: 115,000 VND' },
    });

    try {
      const fakeFile = new Blob(['fake'], { type: 'image/png' });
      const { result } = await scanReceiptImage({
        file: fakeFile,
        apiKey: 'AIzaTestFreeKey',
        preferredEngine: 'auto',
      });

      expect(result.engine).toBe('offline_ocr');
      expect(result.fallbackReason).toContain('Quota');
      expect(result.totalMillion).toBe(0.115);
      expect(mockTerminate).toHaveBeenCalledTimes(1);
    } finally {
      createObjectUrlSpy.mockRestore();
      revokeObjectUrlSpy.mockRestore();
      getCtxSpy.mockRestore();
      toDataUrlSpy.mockRestore();
      toBlobSpy.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
