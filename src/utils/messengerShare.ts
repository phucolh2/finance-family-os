import type { FamilyProfile } from '../types/finance';
import { formatKpiMoneyVNDMillion, formatTableMoneyVNDMillion, formatPercent } from './format';

export interface CaptureResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
}

export interface PartnerMessengerTarget {
  partnerRole: 'husband' | 'wife';
  partnerName: string;
  rawInput: string;
  url: string;
  isConfigured: boolean;
}

/**
 * Chuẩn hóa username / link Messenger thành URL https://m.me/... an toàn.
 * Chặn các scheme không an toàn (vd javascript:, data:) và trả về messenger.com nếu trống.
 */
export function normalizeMessengerUrl(rawInput?: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return 'https://www.messenger.com/';

  const lower = trimmed.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        (host === 'm.me' || host.endsWith('.messenger.com') || host === 'messenger.com' || host.endsWith('.facebook.com') || host === 'facebook.com' || host === 'fb.com')
      ) {
        return `https://${parsed.hostname}${parsed.pathname}${parsed.search}`;
      }
      return 'https://www.messenger.com/';
    } catch {
      return 'https://www.messenger.com/';
    }
  }

  // Handle "m.me/username" or "facebook.com/messages/t/..." without scheme
  if (lower.startsWith('m.me/')) {
    const slug = trimmed.slice(5).replace(/^\/+|\/+$/g, '');
    return slug ? `https://m.me/${encodeURIComponent(slug)}` : 'https://www.messenger.com/';
  }

  // Handle "@username" or plain username/phone (reject URI schemes like javascript: or data:)
  const cleanHandle = trimmed.replace(/^@+/, '').replace(/^\/+|\/+$/g, '');
  if (!cleanHandle || cleanHandle.includes(':') || !/^[a-zA-Z0-9._/-]+$/.test(cleanHandle)) {
    return 'https://www.messenger.com/';
  }

  return `https://m.me/${encodeURIComponent(cleanHandle)}`;
}

/**
 * Lấy thông tin bạn đời (Vợ hoặc Chồng) và link mở Messenger tương ứng với người đang thao tác.
 */
export function getPartnerMessengerTarget(
  profile: FamilyProfile,
  activeActor: 'husband' | 'wife'
): PartnerMessengerTarget {
  const partnerRole = activeActor === 'husband' ? 'wife' : 'husband';
  const partnerName =
    partnerRole === 'wife'
      ? profile.wifeName?.trim() || 'Vợ'
      : profile.husbandName?.trim() || 'Chồng';
  const rawInput =
    partnerRole === 'wife'
      ? profile.wifeMessenger?.trim() || ''
      : profile.husbandMessenger?.trim() || '';

  return {
    partnerRole,
    partnerName,
    rawInput,
    url: normalizeMessengerUrl(rawInput),
    isConfigured: Boolean(rawInput),
  };
}

/**
 * Chụp một DOM element thành PNG Blob bằng html2canvas (lazy-loaded).
 * Tự động loại bỏ hiệu ứng mùa, overlay và nút điều khiển chụp để ảnh sạch đẹp.
 */
export async function captureElementToPngBlob(
  element: HTMLElement,
  options?: {
    backgroundColor?: string | null;
    scale?: number;
  }
): Promise<CaptureResult> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness failure on older environments
    }
  }

  const { default: html2canvas } = await import('html2canvas');
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 2 : 2;
  const requestedScale = options?.scale ?? Math.min(Math.max(dpr, 1.5), 2);

  // Prevent OOM / browser force-close on long scrollable pages & Retina screens
  const rect = element.getBoundingClientRect();
  const baseWidth = Math.max(element.scrollWidth || 0, Math.ceil(rect.width || 0), 1);
  const baseHeight = Math.max(element.scrollHeight || 0, Math.ceil(rect.height || 0), 1);
  const MAX_CANVAS_PIXELS = 12_000_000;
  const MAX_CANVAS_DIM = 4096;
  const pixelBudgetScale = Math.sqrt(MAX_CANVAS_PIXELS / (baseWidth * baseHeight));
  const dimBudgetScale = MAX_CANVAS_DIM / Math.max(baseWidth, baseHeight);
  const scale = Math.max(0.5, Math.min(requestedScale, pixelBudgetScale, dimBudgetScale));

  const canvas = await html2canvas(element, {
    scale,
    useCORS: true,
    logging: false,
    backgroundColor: options?.backgroundColor === undefined ? '#faf7f2' : options.backgroundColor,
    ignoreElements: (el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.dataset.captureIgnore === 'true') return true;
      if (el.hasAttribute('data-seasonal-overlay') || el.hasAttribute('data-seasonal-decor')) return true;
      return false;
    },
    onclone: (_doc, clonedEl) => {
      // Expand any scrollable tables/panels inside cloned capture container
      if (clonedEl instanceof HTMLElement) {
        clonedEl.style.overflow = 'visible';
        clonedEl.style.height = 'auto';
        clonedEl.style.maxHeight = 'none';
      }
    },
  });

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result);
      } else {
        reject(new Error('Không thể tạo dữ liệu ảnh PNG từ canvas.'));
      }
    }, 'image/png');
  });

  return {
    blob,
    dataUrl,
    width: canvas.width,
    height: canvas.height,
  };
}

/** Kiểm tra thiết bị/trình duyệt có hỗ trợ Web Share API kèm gửi File ảnh (Mobile PWA / iOS / Android). */
export function canShareImageFiles(file?: File): boolean {
  if (typeof navigator === 'undefined') return false;
  if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false;
  }
  try {
    const testFile = file || new File([''], 'preview.png', { type: 'image/png' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

export async function shareImageFileNative(
  blob: Blob,
  filename: string,
  title: string,
  text: string
): Promise<'shared' | 'cancelled' | 'unsupported' | 'error'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (!canShareImageFiles(file)) {
    return 'unsupported';
  }
  try {
    await navigator.share({
      files: [file],
      title,
      text,
    });
    return 'shared';
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'error';
  }
}

export function canCopyImageToClipboard(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

/** Copy PNG Blob trực tiếp vào Clipboard để dán Ctrl+V vào Messenger Web/Desktop. */
export async function copyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  if (!canCopyImageToClipboard()) return false;
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'image/png': blob,
      }),
    ]);
    return true;
  } catch {
    return false;
  }
}

/** Copy văn bản vào Clipboard bằng Clipboard API chuẩn trình duyệt. */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function downloadBlobAsPng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function buildCoupleSummaryText(params: {
  husbandName: string;
  wifeName: string;
  month: number;
  year: number;
  income: number;
  expense: number;
  surplus: number;
  savingsRate: number;
  netWorth?: number;
  hideNetWorth?: boolean;
  healthScore: number;
  note?: string;
}): string {
  const {
    husbandName,
    wifeName,
    month,
    year,
    income,
    expense,
    surplus,
    savingsRate,
    netWorth,
    hideNetWorth,
    healthScore,
    note,
  } = params;

  const lines = [
    `📊 Tổng kết Tài chính T${month}/${year} · ${husbandName || 'Chồng'} & ${wifeName || 'Vợ'}`,
  ];
  if (note?.trim()) {
    lines.push(`💌 "${note.trim()}"`);
  }
  lines.push(
    `• Thu nhập: ${formatTableMoneyVNDMillion(income)}`,
    `• Chi tiêu thực tế: ${formatTableMoneyVNDMillion(expense)}`,
    `• Thặng dư ròng: ${surplus >= 0 ? '+' : ''}${formatTableMoneyVNDMillion(surplus)}`,
    `• Tỷ lệ tích lũy: ${formatPercent(savingsRate)} | Điểm SK: ${String(healthScore)}/100`
  );
  if (!hideNetWorth && typeof netWorth === 'number') {
    lines.push(`• Tài sản ròng: ${formatKpiMoneyVNDMillion(netWorth)}`);
  }
  return lines.join('\n');
}
