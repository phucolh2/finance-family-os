import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Settings as SettingsIcon,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { HelpTooltip } from '../ui/HelpTooltip';
import { useAppContext } from '../../context/AppContext';
import { getActiveActor } from '../../config/familyMembers';
import type { ShareModalOptions, ShareMode } from '../../context/ShareContext';
import { computeMonthlyDigestMetrics } from '../../utils/monthlyDigest';
import {
  captureElementToPngBlob,
  canShareImageFiles,
  canCopyImageToClipboard,
  copyImageBlobToClipboard,
  copyTextToClipboard,
  downloadBlobAsPng,
  getPartnerMessengerTarget,
  shareImageFileNative,
  buildCoupleSummaryText,
  type CaptureResult,
} from '../../utils/messengerShare';
import { CoupleDigestPoster } from './CoupleDigestPoster';

interface ShareScreenshotModalProps {
  isOpen: boolean;
  sessionId: number;
  onClose: () => void;
  options: ShareModalOptions;
  onOpenSettings?: () => void;
}

interface ShareModalInnerProps {
  isOpen: boolean;
  onClose: () => void;
  options: ShareModalOptions;
  onOpenSettings?: () => void;
}

const ShareModalBody: React.FC<ShareModalInnerProps> = ({
  isOpen,
  onClose,
  options,
  onOpenSettings,
}) => {
  const { state, selectedPeriodKey } = useAppContext();
  const activeActor = getActiveActor();
  const husbandName = state.profile.husbandName || 'Chồng';
  const wifeName = state.profile.wifeName || 'Vợ';
  const partnerTarget = useMemo(
    () => getPartnerMessengerTarget(state.profile, activeActor),
    [state.profile, activeActor]
  );

  const [mode, setMode] = useState<ShareMode>(options.defaultMode ?? 'couple_card');
  const [note, setNote] = useState(
    options.defaultNote ?? `${partnerTarget.partnerName} ơi xem tổng kết nhà mình nè ❤️`
  );
  const [hideNetWorth, setHideNetWorth] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureResult, setCaptureResult] = useState<CaptureResult | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'copied_img' | 'copied_text' | 'downloaded' | 'shared' | 'error';
    message: string;
  } | null>(null);

  const posterRef = useRef<HTMLDivElement | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const captureGenRef = useRef(0);

  const digest = useMemo(
    () => computeMonthlyDigestMetrics(state, selectedPeriodKey),
    [state, selectedPeriodKey]
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const showFeedback = useCallback(
    (type: 'copied_img' | 'copied_text' | 'downloaded' | 'shared' | 'error', message: string) => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      setFeedback({ type, message });
      feedbackTimerRef.current = window.setTimeout(() => {
        setFeedback(null);
      }, 3200);
    },
    []
  );

  const runCapture = useCallback(
    async (targetMode: ShareMode): Promise<CaptureResult | null> => {
      const gen = ++captureGenRef.current;
      setIsCapturing(true);
      setCaptureError(null);
      try {
        let el: HTMLElement | null = null;
        if (targetMode === 'couple_card') {
          el = posterRef.current?.querySelector<HTMLElement>('#couple-digest-poster-capture') ?? null;
          el ??= posterRef.current;
        } else {
          const selector = options.targetSelector ?? '#main-capture-area';
          el = document.querySelector<HTMLElement>(selector);
          el ??= document.querySelector<HTMLElement>('#main-capture-area');
        }

        if (!el) {
          throw new Error('Không tìm thấy vùng nội dung để chụp ảnh.');
        }

        const res = await captureElementToPngBlob(el, {
          backgroundColor: targetMode === 'couple_card' ? '#fffaf2' : '#faf7f2',
        });
        if (captureGenRef.current !== gen) return null;
        setCaptureResult(res);
        return res;
      } catch (err: unknown) {
        if (captureGenRef.current !== gen) return null;
        const msg = err instanceof Error ? err.message : 'Lỗi khi chụp màn hình.';
        setCaptureError(msg);
        return null;
      } finally {
        if (captureGenRef.current === gen) {
          setIsCapturing(false);
        }
      }
    },
    [options.targetSelector]
  );

  const cardCaptureSignature = mode === 'couple_card' ? `${hideNetWorth}|${note}` : 'screen';

  // Pre-capture ảnh sẵn trong nền để khi bấm nút Chia sẻ / Copy trên iOS Safari & Chrome giữ nguyên user gesture
  useEffect(() => {
    if (!isOpen) {
      captureGenRef.current += 1;
      return;
    }
    const delay = mode === 'couple_card' ? 450 : 200;
    const timer = window.setTimeout(() => {
      void runCapture(mode);
    }, delay);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, mode, cardCaptureSignature, runCapture]);

  const filename = useMemo(() => {
    const base =
      options.filenamePrefix ??
      `Family_OS_T${String(digest.currentMonth)}_${String(digest.currentYear)}`;
    return `${base}${mode === 'couple_card' ? '_The_Tom_Tat' : '_Man_Hinh'}.png`;
  }, [options.filenamePrefix, digest.currentMonth, digest.currentYear, mode]);

  const textSummary = useMemo(() => {
    if (options.customTextSummary && mode === 'screen') {
      return note.trim() ? `💌 "${note.trim()}"\n${options.customTextSummary}` : options.customTextSummary;
    }
    return buildCoupleSummaryText({
      husbandName,
      wifeName,
      month: digest.currentMonth,
      year: digest.currentYear,
      income: digest.totalIncome,
      expense: digest.totalActualExpense,
      surplus: digest.cashflowSurplus,
      savingsRate: digest.savingsRate,
      netWorth: digest.netWorth,
      hideNetWorth,
      healthScore: digest.healthScore,
      note,
    });
  }, [options.customTextSummary, mode, note, husbandName, wifeName, digest, hideNetWorth]);

  const supportsNativeFileShare = useMemo(() => canShareImageFiles(), []);
  const supportsClipboardImage = useMemo(() => canCopyImageToClipboard(), []);

  const ensureCapturedBlob = async (): Promise<Blob | null> => {
    if (captureResult?.blob && !isCapturing) return captureResult.blob;
    const fresh = await runCapture(mode);
    return fresh?.blob ?? null;
  };

  const handleNativeShare = async () => {
    const blob = await ensureCapturedBlob();
    if (!blob) return;
    const status = await shareImageFileNative(
      blob,
      filename,
      options.screenTitle ?? `Tài chính gia đình T${String(digest.currentMonth)}/${String(digest.currentYear)}`,
      textSummary
    );
    if (status === 'shared') {
      showFeedback('shared', 'Đã gửi ảnh qua trình chia sẻ hệ thống!');
    } else if (status === 'unsupported' || status === 'error') {
      const copied = await copyImageBlobToClipboard(blob);
      if (copied) {
        showFeedback('copied_img', 'Thiết bị không hỗ trợ Share File — Đã copy ảnh để bạn dán vào Messenger!');
      } else {
        downloadBlobAsPng(blob, filename);
        showFeedback('downloaded', 'Đã tải ảnh .PNG về máy để bạn gửi qua Messenger!');
      }
    }
  };

  const handleCopyAndOpenMessenger = async () => {
    const blob = await ensureCapturedBlob();
    if (blob && supportsClipboardImage) {
      const ok = await copyImageBlobToClipboard(blob);
      if (ok) {
        showFeedback(
          'copied_img',
          `Đã copy ảnh! Đang mở Messenger (${partnerTarget.partnerName}), nhấn Ctrl + V hoặc Dán để gửi ❤️`
        );
      } else {
        downloadBlobAsPng(blob, filename);
        showFeedback('downloaded', 'Đã tải ảnh .PNG — hãy đính kèm ảnh này vào khung chat Messenger!');
      }
    } else if (blob) {
      downloadBlobAsPng(blob, filename);
      showFeedback('downloaded', 'Đã tải ảnh .PNG — hãy gửi ảnh này vào Messenger!');
    }
    window.open(partnerTarget.url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyImageOnly = async () => {
    const blob = await ensureCapturedBlob();
    if (!blob) return;
    const ok = await copyImageBlobToClipboard(blob);
    if (ok) {
      showFeedback('copied_img', 'Đã copy ảnh vào Clipboard (Ctrl + V để dán)!');
    } else {
      downloadBlobAsPng(blob, filename);
      showFeedback('downloaded', 'Trình duyệt chưa hỗ trợ copy ảnh trực tiếp — Đã tải ảnh .PNG!');
    }
  };

  const handleDownloadPng = async () => {
    const blob = await ensureCapturedBlob();
    if (!blob) return;
    downloadBlobAsPng(blob, filename);
    showFeedback('downloaded', `Đã tải ${filename}!`);
  };

  const handleCopyText = async () => {
    const ok = await copyTextToClipboard(textSummary);
    if (ok) {
      showFeedback('copied_text', 'Đã copy tóm tắt chữ để dán vào Messenger!');
    } else {
      showFeedback('error', 'Không thể copy văn bản vào Clipboard.');
    }
  };

  return (
    <>
      {/* Header */}
      <div className="px-4 sm:px-6 py-3.5 border-b border-family-accent/15 bg-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-2xs shrink-0">
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-serif font-bold text-family-text flex items-center gap-1.5">
              <span>Chụp &amp; Gửi qua Messenger</span>
              <HelpTooltip
                text="Trên điện thoại/PWA: bấm 'Gửi qua Messenger' sẽ mở bảng chia sẻ gốc kèm ảnh. Trên máy tính: bấm 'Copy ảnh & Mở Messenger' rồi dán (Ctrl + V) vào khung chat."
                position="bottom"
              />
            </h3>
            <p className="text-[11px] text-family-textMuted truncate">
              Người nhận gợi ý: <strong className="text-family-text">{partnerTarget.partnerName}</strong>
              {partnerTarget.isConfigured && (
                <span className="text-emerald-700 font-semibold ml-1">({partnerTarget.rawInput})</span>
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-xl hover:bg-stone-100 text-family-textMuted hover:text-family-text transition cursor-pointer"
          aria-label="Đóng cửa sổ chia sẻ"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher + Note Input */}
      <div className="px-4 sm:px-6 pt-3 pb-2.5 bg-stone-50/70 border-b border-family-accent/10 space-y-2.5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-xl bg-family-bgDark/65 p-1 border border-family-accent/15">
            <button
              type="button"
              onClick={() => {
                setMode('couple_card');
                setCaptureResult(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'couple_card'
                  ? 'bg-family-accent text-white shadow-2xs'
                  : 'text-family-textMuted hover:text-family-text'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Thẻ Tóm Tắt Vợ Chồng
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('screen');
                setCaptureResult(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === 'screen'
                  ? 'bg-family-accent text-white shadow-2xs'
                  : 'text-family-textMuted hover:text-family-text'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Chụp màn hình đang xem
            </button>
          </div>

          {mode === 'couple_card' && (
            <button
              type="button"
              onClick={() => {
                setHideNetWorth((v) => !v);
                setCaptureResult(null);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                hideNetWorth
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-800'
                  : 'bg-white border-stone-200 text-family-textMuted hover:text-family-text'
              }`}
              title="Bật để ẩn con số Tổng Tài Sản Ròng trước khi chụp"
            >
              {hideNetWorth ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{hideNetWorth ? 'Đang che Tài sản ròng' : 'Hiện Tài sản ròng'}</span>
            </button>
          )}
        </div>

        {/* Couple Love Note Input */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setCaptureResult(null);
            }}
            placeholder={`Nhắn cho ${partnerTarget.partnerName} (VD: Tháng này mình dư ổn áp nè ❤️)...`}
            className="flex-1 rounded-xl border border-family-accent/20 bg-white px-3 py-2 text-xs text-family-text placeholder:text-family-textLight focus:outline-none focus:border-family-accent focus:ring-2 focus:ring-family-accent/15"
          />
          <button
            type="button"
            onClick={() => void runCapture(mode)}
            className="p-2 rounded-xl bg-white border border-stone-200 text-family-textMuted hover:text-family-accent hover:border-family-accent/35 transition cursor-pointer shrink-0"
            title="Chụp lại ảnh xem trước"
            aria-label="Chụp lại ảnh xem trước"
          >
            <RefreshCw className={`w-4 h-4 ${isCapturing ? 'animate-spin text-family-accent' : ''}`} />
          </button>
        </div>
      </div>

      {/* Scrollable Preview Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-family-bgDeep/35 space-y-3 min-h-[240px]">
        {mode === 'couple_card' && (
          <div ref={posterRef} className="py-1">
            <CoupleDigestPoster
              husbandName={husbandName}
              wifeName={wifeName}
              senderRole={activeActor}
              digest={digest}
              note={note}
              hideNetWorth={hideNetWorth}
            />
          </div>
        )}

        {mode === 'screen' && (
          <div className="flex flex-col items-center justify-center">
            {isCapturing ? (
              <div className="py-16 flex flex-col items-center gap-3 text-family-textMuted">
                <Loader2 className="w-7 h-7 animate-spin text-family-accent" />
                <p className="text-xs font-semibold">Đang chụp màn hình sắc nét...</p>
              </div>
            ) : captureError ? (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs text-center space-y-2">
                <p className="font-bold">Không thể chụp màn hình: {captureError}</p>
                <p className="text-rose-700">Bạn vẫn có thể dùng tab &quot;Thẻ Tóm Tắt Vợ Chồng&quot; hoặc copy tin nhắn chữ ở dưới.</p>
              </div>
            ) : captureResult ? (
              <div className="w-full space-y-2 text-center">
                <div className="rounded-2xl overflow-hidden border border-family-accent/20 shadow-md bg-white max-h-[42dvh] overflow-y-auto">
                  <img
                    src={captureResult.dataUrl}
                    alt="Xem trước ảnh chụp màn hình"
                    className="w-full h-auto block"
                  />
                </div>
                <p className="text-[10px] text-family-textMuted">
                  Ảnh xem trước ({captureResult.width}×{captureResult.height}px · {(captureResult.blob.size / 1024).toFixed(0)} KB)
                </p>
              </div>
            ) : null}
          </div>
        )}

        {/* Accessible Status Live Region */}
        <div role="status" aria-live="polite" className="min-h-[1.25rem] flex justify-center">
          {feedback && (
            <div
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-xs animate-in fade-in ${
                feedback.type === 'error'
                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                  : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
              }`}
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Action Footer */}
      <div className="px-4 sm:px-6 py-3.5 border-t border-family-accent/15 bg-white space-y-2.5 shrink-0">
        <div className="flex flex-col sm:flex-row gap-2">
          {supportsNativeFileShare ? (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0084ff] via-[#6366f1] to-[#ec4899] text-white text-xs font-bold shadow-sm hover:opacity-95 active:scale-[0.99] transition cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Gửi qua Messenger / Chia sẻ ngay</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyAndOpenMessenger()}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0084ff] via-[#6366f1] to-[#a855f7] text-white text-xs font-bold shadow-sm hover:opacity-95 active:scale-[0.99] transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Copy ảnh &amp; Mở Messenger ({partnerTarget.partnerName})</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {supportsClipboardImage && (
              <button
                type="button"
                onClick={() => void handleCopyImageOnly()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-family-text text-xs font-semibold transition cursor-pointer"
              >
                {feedback?.type === 'copied_img' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>Copy ảnh</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-family-text text-xs font-semibold transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải .PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200/80 text-family-text text-xs font-semibold transition cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Copy tóm tắt chữ</span>
            </button>
            {supportsNativeFileShare && partnerTarget.isConfigured && (
              <a
                href={partnerTarget.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Mở chat {partnerTarget.partnerName}</span>
              </a>
            )}
          </div>

          {!partnerTarget.isConfigured && onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-family-accent hover:text-family-accentDark underline cursor-pointer"
            >
              <SettingsIcon className="w-3 h-3" />
              Cài link m.me {partnerTarget.partnerName}
            </button>
          )}
        </div>
      </div>
    </>
  );
};

export const ShareScreenshotModal: React.FC<ShareScreenshotModalProps> = ({
  isOpen,
  sessionId,
  onClose,
  options,
  onOpenSettings,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose} maxWidth="max-w-2xl">
      <ShareModalBody
        key={sessionId}
        isOpen={isOpen}
        onClose={onClose}
        options={options}
        onOpenSettings={onOpenSettings}
      />
    </Modal>
  );
};
