import { GoogleGenerativeAI } from '@google/generative-ai';
import { getActiveGeminiApiKey } from './aiService';
import { formatTableMoneyVNDMillion } from '../utils/format';
import { formatTimestampInsertText } from '../utils/noteMoneyParser';

export interface ScannedReceiptLineItem {
  name: string;
  amountMillion: number;
}

export type ReceiptDocType = 'receipt' | 'bank_transfer' | 'bill_notice' | 'other';

export interface ScannedReceiptResult {
  engine: 'gemini' | 'offline_ocr';
  docType: ReceiptDocType;
  merchant: string;
  dateTime: string;
  paymentMethod: string;
  totalMillion: number;
  items: ScannedReceiptLineItem[];
  formattedNote: string;
  rawText?: string;
  fallbackReason?: string;
}

export interface PreparedReceiptImage {
  previewDataUrl: string;
  geminiBase64: string;
  geminiMimeType: 'image/jpeg';
  ocrCanvasOrBlob: Blob;
}

export interface ScanProgressInfo {
  stage: 'preparing' | 'gemini' | 'ocr_loading' | 'ocr_recognizing' | 'parsing';
  percent: number;
  message: string;
}

const GEMINI_VISION_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-3-flash-preview',
  'gemini-1.5-pro',
];

const MAX_IMAGE_FILE_BYTES = 20 * 1024 * 1024;
const MAX_SCAN_DIMENSION = 1280;
const MAX_PREVIEW_DIMENSION = 480;

function roundSix(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1_000_000) / 1_000_000;
}

function vndToMillion(vnd: number): number {
  if (!Number.isFinite(vnd) || vnd <= 0) return 0;
  return roundSix(vnd / 1_000_000);
}

function loadImageElement(srcUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => { resolve(img); };
    img.onerror = () => { reject(new Error('Không thể đọc dữ liệu ảnh. Hãy thử ảnh JPG/PNG khác.')); };
    img.src = srcUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Không thể nén ảnh để nhận diện hóa đơn.'));
        }
      },
      mime,
      quality
    );
  });
}

/**
 * Nén và chuẩn hóa kích thước ảnh hóa đơn / ảnh chụp màn hình trước khi gửi AI hoặc chạy OCR
 * để tiết kiệm băng thông, chạy mượt trên điện thoại và không tràn bộ nhớ.
 */
export async function prepareReceiptImage(file: Blob): Promise<PreparedReceiptImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn hoặc dán tệp hình ảnh (JPG, PNG, WebP...).');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('Ảnh vượt quá 20MB. Vui lòng chọn ảnh nhẹ hơn.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);

    const scale = Math.min(1, MAX_SCAN_DIMENSION / Math.max(img.width || 1, img.height || 1));
    const scanW = Math.max(1, Math.round(img.width * scale));
    const scanH = Math.max(1, Math.round(img.height * scale));

    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = scanW;
    scanCanvas.height = scanH;
    const scanCtx = scanCanvas.getContext('2d');
    if (!scanCtx) {
      throw new Error('Trình duyệt không hỗ trợ Canvas 2D để xử lý ảnh.');
    }
    scanCtx.drawImage(img, 0, 0, scanW, scanH);

    const jpegDataUrl = scanCanvas.toDataURL('image/jpeg', 0.85);
    const geminiBase64 = jpegDataUrl.split(',')[1] || '';
    const ocrCanvasOrBlob = await canvasToBlob(scanCanvas, 'image/jpeg', 0.9);

    const previewScale = Math.min(1, MAX_PREVIEW_DIMENSION / Math.max(img.width || 1, img.height || 1));
    const prevW = Math.max(1, Math.round(img.width * previewScale));
    const prevH = Math.max(1, Math.round(img.height * previewScale));
    const previewCanvas = document.createElement('canvas');
    previewCanvas.width = prevW;
    previewCanvas.height = prevH;
    const prevCtx = previewCanvas.getContext('2d');
    if (prevCtx) {
      prevCtx.drawImage(img, 0, 0, prevW, prevH);
    }
    const previewDataUrl = prevCtx ? previewCanvas.toDataURL('image/jpeg', 0.72) : jpegDataUrl;

    return {
      previewDataUrl,
      geminiBase64,
      geminiMimeType: 'image/jpeg',
      ocrCanvasOrBlob,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Định dạng kết quả nhận diện hóa đơn thành nội dung Sticky Note chuẩn xác,
 * tương thích hoàn toàn với `analyzeNoteMoney` để tự gợi ý tổng mà không bị cộng trùng món con.
 */
export function formatScannedReceiptToNote(data: {
  docType: ReceiptDocType;
  merchant: string;
  dateTime: string;
  paymentMethod: string;
  totalMillion: number;
  items: ScannedReceiptLineItem[];
}): string {
  const icon =
    data.docType === 'bank_transfer'
      ? '🏦'
      : data.docType === 'receipt' || data.docType === 'bill_notice'
        ? '🧾'
        : '📝';

  const cleanMerchant = data.merchant.trim() || (data.docType === 'bank_transfer' ? 'Chuyển khoản' : 'Hóa đơn');
  const methodNote = data.paymentMethod.trim();
  const merchantWithMethod =
    methodNote && !cleanMerchant.toLowerCase().includes(methodNote.toLowerCase())
      ? `${cleanMerchant} (${methodNote})`
      : cleanMerchant;

  const stamp = data.dateTime.trim() || formatTimestampInsertText();
  const totalPart =
    data.totalMillion > 0 ? `: ${formatTableMoneyVNDMillion(data.totalMillion)}` : '';

  const headerLine = `${icon} ${merchantWithMethod} · ${stamp}${totalPart}`;

  if (data.items.length === 0) {
    return headerLine;
  }

  const itemSummary = data.items
    .slice(0, 6)
    .map((it) => `${it.name} ${formatTableMoneyVNDMillion(it.amountMillion)}`)
    .join(', ');

  return `${headerLine}\n(trong đó: ${itemSummary})`;
}

interface RawGeminiReceiptPayload {
  docType?: unknown;
  merchant?: unknown;
  dateTime?: unknown;
  paymentMethod?: unknown;
  totalVnd?: unknown;
  items?: unknown;
}

/**
 * Trích xuất & chuẩn hóa JSON trả về từ Gemini Vision.
 */
export function parseGeminiReceiptJson(rawResponseText: string): Omit<ScannedReceiptResult, 'engine' | 'rawText' | 'fallbackReason'> {
  const cleaned = rawResponseText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '');

  const jsonStart = cleaned.indexOf('{');
  const jsonEnd = cleaned.lastIndexOf('}');
  const jsonSlice = jsonStart >= 0 && jsonEnd > jsonStart ? cleaned.slice(jsonStart, jsonEnd + 1) : cleaned;

  const parsed = JSON.parse(jsonSlice) as RawGeminiReceiptPayload;

  const rawDocType = typeof parsed.docType === 'string' ? parsed.docType : '';
  const docType: ReceiptDocType =
    rawDocType === 'bank_transfer' || rawDocType === 'bill_notice' || rawDocType === 'other'
      ? rawDocType
      : 'receipt';

  const merchant =
    typeof parsed.merchant === 'string' && parsed.merchant.trim()
      ? parsed.merchant.trim()
      : docType === 'bank_transfer'
        ? 'Chuyển khoản'
        : 'Hóa đơn';

  const dateTime =
    typeof parsed.dateTime === 'string' && parsed.dateTime.trim()
      ? parsed.dateTime.trim()
      : formatTimestampInsertText();

  const paymentMethod =
    typeof parsed.paymentMethod === 'string' ? parsed.paymentMethod.trim() : '';

  const totalVndNum = typeof parsed.totalVnd === 'number' ? parsed.totalVnd : Number(parsed.totalVnd);
  let totalMillion = Number.isFinite(totalVndNum) && totalVndNum > 0 ? vndToMillion(totalVndNum) : 0;

  const items: ScannedReceiptLineItem[] = [];
  if (Array.isArray(parsed.items)) {
    for (const rawItem of parsed.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const obj = rawItem as { name?: unknown; amountVnd?: unknown };
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const vnd = typeof obj.amountVnd === 'number' ? obj.amountVnd : Number(obj.amountVnd);
      if (!name || !Number.isFinite(vnd) || vnd <= 0) continue;
      items.push({
        name: name.slice(0, 38),
        amountMillion: vndToMillion(vnd),
      });
    }
  }

  if (totalMillion <= 0 && items.length > 0) {
    totalMillion = roundSix(items.reduce((acc, it) => acc + it.amountMillion, 0));
  }

  const formattedNote = formatScannedReceiptToNote({
    docType,
    merchant,
    dateTime,
    paymentMethod,
    totalMillion,
    items,
  });

  return {
    docType,
    merchant,
    dateTime,
    paymentMethod,
    totalMillion,
    items,
    formattedNote,
  };
}

export async function scanReceiptWithGemini(
  apiKey: string,
  prepared: PreparedReceiptImage
): Promise<ScannedReceiptResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Chưa cấu hình Gemini API Key.');
  }

  const genAI = new GoogleGenerativeAI(cleanKey);
  const prompt = `Bạn là trợ lý trích xuất hóa đơn & giao dịch ngân hàng Việt Nam cho ứng dụng tài chính gia đình.
Hãy đọc ảnh hóa đơn bán lẻ, hóa đơn điện/nước/ăn uống, hoặc ảnh chụp màn hình chuyển khoản ngân hàng/ví điện tử (VCB, MBBank, Techcombank, TPBank, BIDV, MoMo, ZaloPay, ShopeePay...).
Chỉ trả về DUY NHẤT một đối tượng JSON hợp lệ (không thêm chữ giải thích bên ngoài) với cấu trúc:
{
  "docType": "receipt" | "bank_transfer" | "bill_notice" | "other",
  "merchant": "Tên cửa hàng / quán / dịch vụ hoặc ngân hàng & người nhận ngắn gọn",
  "dateTime": "HH:mm dd/MM/yyyy hoặc dd/MM/yyyy đọc được trên ảnh (để trống nếu không có)",
  "paymentMethod": "CK" | "Tiền mặt" | "Thẻ" | "Ví" | "",
  "totalVnd": 0,
  "items": [
    { "name": "Tên món/khoản ngắn gọn", "amountVnd": 0 }
  ]
}
Quy tắc bắt buộc:
- totalVnd và amountVnd là SỐ NGUYÊN tính theo đồng VND (ví dụ: 271,000 đ -> 271000; 5.215 triệu -> 5215000).
- Nếu là ảnh chuyển khoản thành công, tuyệt đối KHÔNG nhầm "Số dư" hoặc "Số tài khoản" hoặc "Mã giao dịch" thành totalVnd — chỉ lấy đúng Số tiền giao dịch/thanh toán.
- Không bịa số nếu ảnh không hiển thị số tiền.`;

  let lastError: unknown = null;
  for (const modelName of GEMINI_VISION_MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1024,
        },
      });

      const result = await model.generateContent([
        prompt,
        {
          inlineData: {
            mimeType: prepared.geminiMimeType,
            data: prepared.geminiBase64,
          },
        },
      ]);

      const rawText = result.response.text();
      if (rawText && rawText.trim().length > 0) {
        const parsed = parseGeminiReceiptJson(rawText);
        return {
          ...parsed,
          engine: 'gemini',
          rawText,
        };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw new Error(
    `Gemini Vision không phản hồi: ${(lastError as Error)?.message || 'Lỗi kết nối hoặc hết hạn mức miễn phí'}`
  );
}

function stripAccents(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

const BANK_KEYWORDS_RE =
  /\b(?:chuyen\s+khoan|giao\s+dich\s+thanh\s+cong|chuyen\s+tien|tai\s+khoan|nguoi\s+nhan|nguoi\s+thu\s+huong|vietcombank|vcb|mbbank|techcombank|tpbank|bidv|vietinbank|acb|vpbank|sacombank|momo|zalopay|napas|vietqr)\b/i;

const TOTAL_LINE_RE =
  /(?:tong\s+cong|tong\s+thanh\s+toan|tong\s+tien|thanh\s+tien|phai\s+tra|khach\s+phai\s+tra|can\s+thanh\s+toan|so\s+tien(?:\s+giao\s+dich)?|giao\s+dich\s+thanh\s+cong|total|grand\s+total|amount)/i;

const IGNORE_AMOUNT_LINE_RE =
  /(?:so\s+du|balance|tien\s+thua|tien\s+thoi|tien\s+khach\s+dua|khach\s+dua|tien\s+mat\s*:|ma\s+gd|ma\s+giao\s+dich|ma\s+tham\s+chieu|ref\s*no|so\s+tk|so\s+tai\s+khoan|stk|mst|ma\s+so\s+thue|dt|tel|hotline|zalo)/i;

const NON_MERCHANT_LINE_RE =
  /^(?:hoa\s+don|phieu\s+tinh\s+tien|phieu\s+thanh\s+toan|bien\s+lai|mst|ma\s+so|dia\s+chi|dc|dt|tel|hotline|ngay|gio|thu\s+ngan|quay|ban|giao\s+dich\s+thanh\s+cong|chi\s+tiet\s+giao\s+dich|\d+[/:.\-\s]*$)/i;

const NON_ITEM_SUMMARY_RE =
  /(?:tam\s+tinh|subtotal|giam\s+gia|chiet\s+khau|khuyen\s+mai|vat|thue|sl\b)/i;

function extractVndAmountsFromOcrLine(line: string): number[] {
  // Mask dates & times first so 22/12/2026 or 18:45 never turn into VND amounts
  const cleanLine = line
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

  const amounts: number[] = [];
  const usedRanges: [number, number][] = [];

  const isOverlapping = (start: number, end: number) =>
    usedRanges.some(([s, e]) => start < e && end > s);

  // 1. Grouped thousands with '.', ',', or single space (common in thermal receipt OCR: "150.000", "271,000", "271 000 đ")
  const groupedRe = /(\d{1,3}(?:[.,]\d{3})+|\d{1,3}(?:\s\d{3})+)(?:\s*(?:đ|d|vnd))?(?![\d])/gi;
  let m: RegExpExecArray | null;
  while ((m = groupedRe.exec(cleanLine)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isOverlapping(start, end)) continue;
    const digits = m[1].replace(/[^\d]/g, '');
    const val = Number(digits);
    if (Number.isFinite(val) && val >= 1000 && val <= 5_000_000_000) {
      amounts.push(val);
      usedRanges.push([start, end]);
    }
  }

  // 2. Explicit k / tr shorthand if receipt uses e.g. "85k" or "1.5tr"
  const unitRe = /(\d+(?:[.,]\d+)?)\s*(k|tr|triệu|đ|vnd)(?![a-zA-Z\dđĐà-ỹÀ-Ỹ])/gi;
  while ((m = unitRe.exec(cleanLine)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isOverlapping(start, end)) continue;
    const rawNum = Number(m[1].replace(/,/g, '.'));
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
    let vnd = 0;
    if (unit === 'k') vnd = Math.round(rawNum * 1000);
    else if (unit === 'tr' || unit === 'triệu') vnd = Math.round(rawNum * 1_000_000);
    else if (rawNum >= 1000) vnd = Math.round(rawNum);
    if (vnd >= 1000 && vnd <= 5_000_000_000) {
      amounts.push(vnd);
      usedRanges.push([start, end]);
    }
  }

  // 3. Ungrouped VND integer with explicit đ/VND suffix e.g. "271000 VND"
  const plainVndRe = /\b(\d{4,10})\s*(?:đ|vnd)\b/gi;
  while ((m = plainVndRe.exec(cleanLine)) !== null) {
    const start = m.index;
    const end = start + m[0].length;
    if (isOverlapping(start, end)) continue;
    const val = Number(m[1]);
    if (Number.isFinite(val) && val >= 1000 && val <= 5_000_000_000) {
      amounts.push(val);
      usedRanges.push([start, end]);
    }
  }

  return amounts;
}

function extractDateTimeFromOcrText(text: string): string {
  const dateMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/.exec(text);
  const timeMatch = /\b(\d{1,2}):(\d{2})(?::\d{2})?\b/.exec(text);

  const timePart = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '';
  const datePart = dateMatch
    ? `${dateMatch[1].padStart(2, '0')}/${dateMatch[2].padStart(2, '0')}/${
        dateMatch[3].length === 2 ? `20${dateMatch[3]}` : dateMatch[3]
      }`
    : '';

  if (timePart && datePart) return `${timePart} ${datePart}`;
  if (datePart) return datePart;
  return formatTimestampInsertText();
}

/**
 * Bộ phân tích văn bản OCR tiếng Việt ngoại tuyến (100% miễn phí, không cần API key)
 * cho hóa đơn siêu thị/quán ăn và ảnh chụp chuyển khoản ngân hàng.
 */
export function parseReceiptTextOffline(
  rawText: string
): Omit<ScannedReceiptResult, 'engine' | 'rawText' | 'fallbackReason'> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const asciiText = stripAccents(rawText);
  const isBankTransfer = BANK_KEYWORDS_RE.test(asciiText);
  const docType: ReceiptDocType = isBankTransfer ? 'bank_transfer' : 'receipt';
  const paymentMethod = isBankTransfer ? 'CK' : '';
  const dateTime = extractDateTimeFromOcrText(rawText);

  let merchant = '';
  for (const line of lines.slice(0, 8)) {
    const clean = line.replace(/[|_*~`]+/g, ' ').trim();
    if (clean.length < 3 || clean.length > 48) continue;
    if (NON_MERCHANT_LINE_RE.test(stripAccents(clean))) continue;
    if (/^\d[\d.,\sđvndk+-]*$/i.test(clean)) continue;
    merchant = clean;
    break;
  }

  if (isBankTransfer) {
    const bankMatch = /\b(Vietcombank|MBBank|Techcombank|TPBank|BIDV|VietinBank|ACB|VPBank|Sacombank|MoMo|ZaloPay)\b/i.exec(
      rawText
    );
    const receiverMatch = /(?:nguoi\s+nhan|ten\s+nguoi\s+huong|noi\s+dung)\s*[:-]?\s*([^\n]{3,36})/i.exec(
      asciiText
    );
    if (bankMatch && receiverMatch) {
      merchant = `${bankMatch[1]} · ${receiverMatch[1].trim()}`;
    } else if (bankMatch) {
      merchant = bankMatch[1];
    } else if (!merchant) {
      merchant = 'Chuyển khoản ngân hàng';
    }
  } else if (!merchant) {
    merchant = 'Hóa đơn chụp';
  }

  let totalFromKeyword = 0;
  let maxCandidate = 0;
  const items: ScannedReceiptLineItem[] = [];

  for (const line of lines) {
    const asciiLine = stripAccents(line);
    if (IGNORE_AMOUNT_LINE_RE.test(asciiLine)) continue;
    const amounts = extractVndAmountsFromOcrLine(line);
    if (amounts.length === 0) continue;

    const lineAmount = amounts[amounts.length - 1];
    if (TOTAL_LINE_RE.test(asciiLine)) {
      if (lineAmount > totalFromKeyword) {
        totalFromKeyword = lineAmount;
      }
      continue;
    }

    if (lineAmount > maxCandidate) {
      maxCandidate = lineAmount;
    }

    // Collect probable line items on retail receipts (skip quantity/summary labels)
    if (!isBankTransfer && !NON_ITEM_SUMMARY_RE.test(asciiLine)) {
      const itemLabel = line
        .replace(/(\d{1,3}(?:[.,\s]\d{3})+|\d+(?:[.,]\d+)?\s*(?:k|tr|triệu|đ|vnd)|\d{4,10}\s*(?:đ|vnd))/gi, ' ')
        .replace(/\b\d+\s*[x×*]\b/gi, ' ')
        .replace(/[:\-–•·]+/g, ' ')
        .trim();
      if (itemLabel.length >= 2 && items.length < 8) {
        items.push({
          name: itemLabel.slice(0, 32),
          amountMillion: vndToMillion(lineAmount),
        });
      }
    }
  }

  const totalVnd = totalFromKeyword > 0 ? totalFromKeyword : maxCandidate;
  const totalMillion = vndToMillion(totalVnd);

  // Filter items that accidentally match totalVnd directly when only 1 line exists
  const cleanItems =
    items.length === 1 && items[0].amountMillion === totalMillion ? [] : items;

  const formattedNote = formatScannedReceiptToNote({
    docType,
    merchant,
    dateTime,
    paymentMethod,
    totalMillion,
    items: cleanItems,
  });

  return {
    docType,
    merchant,
    dateTime,
    paymentMethod,
    totalMillion,
    items: cleanItems,
    formattedNote,
  };
}

export async function scanReceiptWithOfflineOcr(
  prepared: PreparedReceiptImage,
  onProgress?: (info: ScanProgressInfo) => void
): Promise<ScannedReceiptResult> {
  onProgress?.({
    stage: 'ocr_loading',
    percent: 15,
    message: 'Đang nạp bộ đọc hóa đơn OCR miễn phí (không tốn phí AI)...',
  });

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(['vie', 'eng'], undefined, {
    logger: (msg) => {
      const pct = Math.max(15, Math.min(92, Math.round((msg.progress || 0) * 100)));
      if (msg.status === 'recognizing text') {
        onProgress?.({
          stage: 'ocr_recognizing',
          percent: pct,
          message: `Đang đọc chữ trên hóa đơn... ${pct}%`,
        });
      } else if (msg.status) {
        onProgress?.({
          stage: 'ocr_loading',
          percent: Math.min(60, pct),
          message: 'Đang chuẩn bị ngôn ngữ tiếng Việt...',
        });
      }
    },
  });

  try {
    const result = await worker.recognize(prepared.ocrCanvasOrBlob);
    const rawText = result.data?.text || '';
    onProgress?.({
      stage: 'parsing',
      percent: 96,
      message: 'Đang tổng hợp số tiền & ngày giờ...',
    });
    const parsed = parseReceiptTextOffline(rawText);
    return {
      ...parsed,
      engine: 'offline_ocr',
      rawText,
    };
  } finally {
    await worker.terminate();
  }
}

export interface ScanReceiptOptions {
  file: Blob;
  preferredEngine?: 'auto' | 'gemini' | 'offline_ocr';
  apiKey?: string;
  onProgress?: (info: ScanProgressInfo) => void;
}

/**
 * Quét & nhận diện hóa đơn/chuyển khoản qua ảnh chụp hoặc ảnh tải lên:
 * - Nếu có Gemini API key (`auto`/`gemini`): ưu tiên Gemini Vision (siêu chuẩn với bill nhăn/mờ/app ngân hàng).
 * - Nếu chưa có key hoặc Gemini lỗi/hết quota: tự động chạy Tesseract OCR tiếng Việt miễn phí 100% trên trình duyệt.
 */
export async function scanReceiptImage(options: ScanReceiptOptions): Promise<{
  prepared: PreparedReceiptImage;
  result: ScannedReceiptResult;
}> {
  const { file, preferredEngine = 'auto', onProgress } = options;
  const activeKey = (options.apiKey ?? getActiveGeminiApiKey()).trim();

  onProgress?.({
    stage: 'preparing',
    percent: 8,
    message: 'Đang xử lý & tối ưu ảnh hóa đơn...',
  });
  const prepared = await prepareReceiptImage(file);

  if (preferredEngine !== 'offline_ocr' && activeKey) {
    try {
      onProgress?.({
        stage: 'gemini',
        percent: 45,
        message: 'Đang đọc hóa đơn bằng Gemini AI...',
      });
      const result = await scanReceiptWithGemini(activeKey, prepared);
      return { prepared, result };
    } catch (err) {
      if (preferredEngine === 'gemini') {
        throw err;
      }
      const reason = (err as Error)?.message || 'Gemini AI tạm bận';
      const fallback = await scanReceiptWithOfflineOcr(prepared, onProgress);
      return {
        prepared,
        result: {
          ...fallback,
          fallbackReason: reason,
        },
      };
    }
  }

  const offlineResult = await scanReceiptWithOfflineOcr(prepared, onProgress);
  return { prepared, result: offlineResult };
}
