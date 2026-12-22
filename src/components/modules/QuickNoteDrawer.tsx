import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  StickyNote,
  Plus,
  Pin,
  Trash2,
  X,
  Copy,
  Check,
  Clock,
  Calculator,
  ChevronDown,
  ChevronUp,
  Search,
  RotateCcw,
  Camera,
  ImagePlus,
  Loader2,
  Send,
  Sparkles,
  KeyRound,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { getActiveActor } from '../../config/familyMembers';
import { copyTextToClipboard } from '../../utils/messengerShare';
import { formatTableMoneyVNDMillion } from '../../utils/format';
import {
  analyzeNoteMoney,
  summarizeNoteMoneyItems,
  formatNoteDateTime,
  formatFullNoteTimestamp,
  formatTimestampInsertText,
} from '../../utils/noteMoneyParser';
import { getActiveGeminiApiKey } from '../../services/aiService';
import {
  scanReceiptImage,
  type ScannedReceiptResult,
  type ScanProgressInfo,
} from '../../services/receiptScanner';
import { HelpTooltip } from '../ui/HelpTooltip';
import { PortalOverlay } from '../ui/Modal';
import { LoveBurstOverlay, useLoveBurst } from '../ui/LoveBurstOverlay';

export type StickyColor = 'amber' | 'rose' | 'emerald' | 'sky';

export interface QuickNoteItem {
  id: string;
  text: string;
  color?: StickyColor;
  author: 'husband' | 'wife';
  authorName: string;
  createdAt: number;
  updatedAt?: number;
  pinned?: boolean;
  // Legacy optional fields kept for backward compatibility
  category?: string;
  done?: boolean;
}

const STICKY_COLORS: Record<
  StickyColor,
  { card: string; header: string; dot: string; label: string }
> = {
  amber: {
    card: 'bg-[#fef7d6] border-[#f3e19c] text-[#3d3111]',
    header: 'border-[#efe0a6]/80',
    dot: 'bg-amber-400',
    label: 'Vàng kem',
  },
  rose: {
    card: 'bg-[#ffe8ee] border-[#f8c8d6] text-[#451726]',
    header: 'border-[#f4bdd0]/80',
    dot: 'bg-rose-400',
    label: 'Hồng phấn',
  },
  emerald: {
    card: 'bg-[#e6f7ed] border-[#b7e4ca] text-[#113824]',
    header: 'border-[#aee0c2]/80',
    dot: 'bg-emerald-400',
    label: 'Xanh lá',
  },
  sky: {
    card: 'bg-[#e7f3ff] border-[#bedcf9] text-[#132e4a]',
    header: 'border-[#b8d7f5]/80',
    dot: 'bg-sky-400',
    label: 'Xanh trời',
  },
};

const EMPTY_NOTES: QuickNoteItem[] = [];
const EMPTY_CONFIG: Record<string, any> = {};

/** Chuẩn hóa danh sách giấy nhớ để tránh crash nếu dữ liệu Cloud/cũ bị lỗi kiểu */
export function normalizeQuickNotes(raw: unknown): QuickNoteItem[] {
  if (!Array.isArray(raw)) return EMPTY_NOTES;
  const valid: QuickNoteItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Partial<QuickNoteItem>;
    if (typeof record.id !== 'string' || !record.id) continue;
    const safeColor: StickyColor =
      record.color && record.color in STICKY_COLORS ? record.color : 'amber';
    const safeAuthor: 'husband' | 'wife' = record.author === 'wife' ? 'wife' : 'husband';
    const safeText =
      typeof record.text === 'string' ? record.text : String((record as { text?: unknown }).text ?? '');
    const safeCreatedAt =
      typeof record.createdAt === 'number' && Number.isFinite(record.createdAt)
        ? record.createdAt
        : 0;
    const safeUpdatedAt =
      typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt)
        ? record.updatedAt
        : undefined;
    valid.push({
      ...record,
      id: record.id,
      text: safeText,
      color: safeColor,
      author: safeAuthor,
      authorName:
        typeof record.authorName === 'string' && record.authorName.trim()
          ? record.authorName
          : safeAuthor === 'husband'
            ? 'Chồng'
            : 'Vợ',
      createdAt: safeCreatedAt,
      updatedAt: safeUpdatedAt,
      pinned: Boolean(record.pinned),
    });
  }
  return valid;
}

export function sortQuickNotes(notes: QuickNoteItem[]): QuickNoteItem[] {
  if (!Array.isArray(notes)) return [];
  return [...notes].sort((a, b) => {
    if (Boolean(a?.pinned) !== Boolean(b?.pinned)) return a?.pinned ? -1 : 1;
    const bTs = typeof b?.createdAt === 'number' && Number.isFinite(b.createdAt) ? b.createdAt : 0;
    const aTs = typeof a?.createdAt === 'number' && Number.isFinite(a.createdAt) ? a.createdAt : 0;
    return bTs - aTs;
  });
}

function useQuickNotesState() {
  const { state, updateToolConfig } = useAppContext();
  const actor = getActiveActor();
  const husbandName = state.profile?.husbandName?.trim() || 'Chồng';
  const wifeName = state.profile?.wifeName?.trim() || 'Vợ';
  const actorName = actor === 'husband' ? husbandName : wifeName;

  const rawConfig = state.toolConfigs?.quick_notes;
  const safeConfig =
    rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig)
      ? (rawConfig as Record<string, any>)
      : EMPTY_CONFIG;

  const rawNotes = useMemo(() => normalizeQuickNotes(safeConfig.notes), [safeConfig.notes]);
  const notes = useMemo(() => sortQuickNotes(rawNotes), [rawNotes]);

  const configRef = useRef<Record<string, any>>(safeConfig);
  const notesRef = useRef<QuickNoteItem[]>(rawNotes);
  const updateToolConfigRef = useRef(updateToolConfig);
  useEffect(() => {
    configRef.current = safeConfig;
    notesRef.current = rawNotes;
    updateToolConfigRef.current = updateToolConfig;
  }, [safeConfig, rawNotes, updateToolConfig]);

  const persistNotes = useCallback((next: QuickNoteItem[]) => {
    const nextConfig = {
      ...configRef.current,
      notes: next,
      updatedAt: Date.now(),
    };
    notesRef.current = next;
    configRef.current = nextConfig;
    updateToolConfigRef.current('quick_notes', nextConfig);
  }, []);

  const addNote = useCallback((text: string, color: StickyColor = 'amber') => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const item: QuickNoteItem = {
      id: `qn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed,
      color,
      author: actor,
      authorName: actorName,
      createdAt: Date.now(),
      pinned: false,
    };
    persistNotes([item, ...notesRef.current]);
    return true;
  }, [actor, actorName, persistNotes]);

  const updateNoteText = useCallback((id: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const current = notesRef.current;
    const target = current.find((n) => n.id === id);
    if (!target || target.text === trimmed) return;
    const next = current.map((n) =>
      n.id === id ? { ...n, text: trimmed, updatedAt: Date.now() } : n
    );
    persistNotes(next);
  }, [persistNotes]);

  const changeColor = useCallback((id: string, color: StickyColor) => {
    const next = notesRef.current.map((n) => (n.id === id ? { ...n, color } : n));
    persistNotes(next);
  }, [persistNotes]);

  const togglePin = useCallback((id: string) => {
    const next = notesRef.current.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n));
    persistNotes(next);
  }, [persistNotes]);

  const deleteNote = useCallback((id: string) => {
    const next = notesRef.current.filter((n) => n.id !== id);
    persistNotes(next);
  }, [persistNotes]);

  const restoreNote = useCallback((item: QuickNoteItem) => {
    if (notesRef.current.some((n) => n.id === item.id)) return;
    persistNotes([item, ...notesRef.current]);
  }, [persistNotes]);

  return {
    notes,
    actorName,
    addNote,
    updateNoteText,
    changeColor,
    togglePin,
    deleteNote,
    restoreNote,
  };
}

interface StickyCardProps {
  note: QuickNoteItem;
  isParentOpen?: boolean;
  onSaveText: (id: string, text: string) => void;
  onChangeColor: (id: string, color: StickyColor) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
}

const StickyCard: React.FC<StickyCardProps> = ({
  note,
  isParentOpen = true,
  onSaveText,
  onChangeColor,
  onTogglePin,
  onDelete,
}) => {
  const [text, setText] = useState(note.text);
  const [copied, setCopied] = useState(false);
  const [copiedSumKind, setCopiedSumKind] = useState<'net' | 'expense' | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [toggledOverrides, setToggledOverrides] = useState<Record<string, boolean>>({});
  const theme = STICKY_COLORS[note.color || 'amber'] || STICKY_COLORS.amber;

  const isFocusedRef = useRef(false);
  const deletedRef = useRef(false);
  const latestTextRef = useRef(note.text);
  const savedTextRef = useRef(note.text);
  const onSaveTextRef = useRef(onSaveText);
  const debounceTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const sumCopyTimerRef = useRef<number | null>(null);
  useEffect(() => {
    onSaveTextRef.current = onSaveText;
  }, [onSaveText]);

  useEffect(() => {
    const hasUnsavedLocal = isFocusedRef.current && latestTextRef.current !== savedTextRef.current;
    savedTextRef.current = note.text;
    if (!hasUnsavedLocal) {
      setText(note.text);
      latestTextRef.current = note.text;
    }
  }, [note.text]);

  const flushPendingSave = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (deletedRef.current) return;
    const trimmed = latestTextRef.current.trim();
    if (trimmed && trimmed !== savedTextRef.current) {
      savedTextRef.current = trimmed;
      onSaveTextRef.current(note.id, trimmed);
    }
  }, [note.id]);

  // Flush pending unblurred edits immediately when parent modal closes (Escape/X/backdrop/Alt+N)
  useEffect(() => {
    if (!isParentOpen) {
      flushPendingSave();
    }
  }, [isParentOpen, flushPendingSave]);

  // Flush any pending unblurred edits when closing/unmounting (except when deleted)
  useEffect(() => {
    deletedRef.current = false;
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (sumCopyTimerRef.current !== null) {
        window.clearTimeout(sumCopyTimerRef.current);
        sumCopyTimerRef.current = null;
      }
      flushPendingSave();
    };
  }, [note.id, flushPendingSave]);

  const parsedNoteMoney = useMemo(() => analyzeNoteMoney(text), [text]);
  const effectiveExcludedIds = useMemo(() => {
    const set = new Set<string>();
    for (const item of parsedNoteMoney.items) {
      const included = toggledOverrides[item.id] ?? item.includedByDefault;
      if (!included) set.add(item.id);
    }
    return set;
  }, [parsedNoteMoney.items, toggledOverrides]);
  const summary = useMemo(
    () => summarizeNoteMoneyItems(parsedNoteMoney.items, effectiveExcludedIds),
    [parsedNoteMoney.items, effectiveExcludedIds]
  );

  const handleCopySuggestedAmount = async (amount: number, kind: 'net' | 'expense') => {
    const ok = await copyTextToClipboard(String(amount));
    if (!ok) return;
    setCopiedSumKind(kind);
    if (sumCopyTimerRef.current !== null) window.clearTimeout(sumCopyTimerRef.current);
    sumCopyTimerRef.current = window.setTimeout(() => {
      sumCopyTimerRef.current = null;
      setCopiedSumKind(null);
    }, 1800);
  };

  const hasEditedTimestamp =
    typeof note.updatedAt === 'number' &&
    Number.isFinite(note.updatedAt) &&
    note.updatedAt > (note.createdAt || 0) + 60_000;
  const fullTimestampTitle = hasEditedTimestamp
    ? `Tạo lúc ${formatFullNoteTimestamp(note.createdAt)} · Sửa lúc ${formatFullNoteTimestamp(note.updatedAt)}`
    : `Tạo lúc ${formatFullNoteTimestamp(note.createdAt)}`;
  const cardRows = Math.min(6, Math.max(3, text.split('\n').length + Math.floor(text.length / 44)));

  const handleTextChange = (nextVal: string) => {
    setText(nextVal);
    latestTextRef.current = nextVal;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const trimmed = nextVal.trim();
    if (trimmed && trimmed !== savedTextRef.current) {
      debounceTimerRef.current = window.setTimeout(() => {
        debounceTimerRef.current = null;
        flushPendingSave();
      }, 350);
    }
  };

  const handleCopy = async () => {
    const copyContent = latestTextRef.current.trim() || note.text;
    const ok = await copyTextToClipboard(copyContent);
    if (!ok) return;
    setCopied(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(false);
    }, 1800);
  };

  return (
    <div
      className={`rounded-2xl border p-3 shadow-xs transition flex flex-col justify-between min-h-[120px] ${theme.card}`}
    >
      {/* Header row (wraps cleanly on narrow phones so timestamps stay clear and controls stay easy to tap) */}
      <div className={`flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pb-2 mb-2 border-b ${theme.header}`}>
        <span
          className="text-[11px] sm:text-[10px] font-semibold opacity-80 flex items-center gap-1 min-w-0"
          title={fullTimestampTitle}
        >
          <span className="truncate max-w-[120px] sm:max-w-[110px]">
            {note.author === 'husband' ? '👨‍💼' : '👩‍💼'} {note.authorName}
          </span>
          <span className="shrink-0 opacity-85">
            · {formatNoteDateTime(note.createdAt)}
            {hasEditedTimestamp ? ' (sửa)' : ''}
          </span>
        </span>

        <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
          {(Object.keys(STICKY_COLORS) as StickyColor[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => { onChangeColor(note.id, c); }}
              className={`w-4 h-4 sm:w-3 sm:h-3 rounded-full ${STICKY_COLORS[c].dot} cursor-pointer transition-transform ${
                (note.color || 'amber') === c ? 'ring-2 ring-offset-1 ring-black/40 scale-110' : 'opacity-55 hover:opacity-100'
              }`}
              title={STICKY_COLORS[c].label}
              aria-label={`Đổi màu ${STICKY_COLORS[c].label}`}
            />
          ))}

          <button
            type="button"
            onClick={() => {
              void handleCopy();
            }}
            className={`min-h-[32px] min-w-[32px] sm:min-h-[26px] sm:min-w-[26px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ml-0.5 ${
              copied ? 'bg-black/10 opacity-100 text-emerald-700' : 'opacity-55 hover:opacity-100 hover:bg-black/10'
            }`}
            title={copied ? 'Đã copy' : 'Copy nội dung'}
            aria-label="Copy nội dung giấy nhớ"
          >
            {copied ? <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3" /> : <Copy className="w-3.5 h-3.5 sm:w-3 sm:h-3" />}
          </button>

          <button
            type="button"
            onClick={() => { onTogglePin(note.id); }}
            className={`min-h-[32px] min-w-[32px] sm:min-h-[26px] sm:min-w-[26px] inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              note.pinned ? 'bg-black/10 opacity-100' : 'opacity-55 hover:opacity-100 hover:bg-black/10'
            }`}
            title={note.pinned ? 'Bỏ ghim' : 'Ghim giấy nhớ'}
            aria-label={note.pinned ? 'Bỏ ghim giấy nhớ' : 'Ghim giấy nhớ'}
          >
            <Pin className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              deletedRef.current = true;
              if (debounceTimerRef.current !== null) {
                window.clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
              }
              onDelete(note.id);
            }}
            className="min-h-[32px] min-w-[32px] sm:min-h-[26px] sm:min-w-[26px] inline-flex items-center justify-center rounded-lg opacity-55 hover:opacity-100 hover:bg-black/10 transition-colors cursor-pointer"
            title="Xóa giấy nhớ"
            aria-label="Xóa giấy nhớ"
          >
            <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
          </button>
        </div>
      </div>

      {/* Editable Sticky Content (16px on mobile prevents iOS Safari zoom) */}
      <textarea
        value={text}
        onFocus={() => {
          isFocusedRef.current = true;
        }}
        onChange={(e) => { handleTextChange(e.target.value); }}
        onBlur={() => {
          isFocusedRef.current = false;
          flushPendingSave();
          if (!latestTextRef.current.trim()) {
            setText(savedTextRef.current);
            latestTextRef.current = savedTextRef.current;
          }
        }}
        rows={cardRows}
        aria-label={`Nội dung giấy nhớ của ${note.authorName}`}
        className="w-full flex-1 max-h-52 overflow-y-auto bg-transparent resize-none text-base sm:text-sm font-medium leading-relaxed focus:outline-none placeholder:opacity-50"
        placeholder="Ghi chú..."
      />

      {/* Smart Total Suggestion Footer */}
      {summary.shouldSuggest && (
        <div className={`mt-2 pt-2 sm:pt-1.5 border-t ${theme.header} space-y-1.5`}>
          <div className="flex items-center justify-between gap-1.5 flex-wrap text-xs sm:text-[11px]">
            <div
              className="flex items-center gap-1.5 flex-wrap min-w-0"
              title={
                summary.exactNetMillion !== summary.netMillion
                  ? `Tổng chính xác: ${summary.exactNetMillion} triệu`
                  : undefined
              }
            >
              <Calculator className="w-3.5 h-3.5 sm:w-3 sm:h-3 opacity-70 shrink-0" />
              {summary.hasMixedSigns ? (
                <>
                  <span className="font-bold">
                    Còn: {formatTableMoneyVNDMillion(summary.netMillion)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void handleCopySuggestedAmount(summary.expenseAbsMillion, 'expense');
                    }}
                    className="min-h-[30px] sm:min-h-0 px-2 py-1 sm:px-1.5 sm:py-0.5 rounded-lg sm:rounded-md bg-black/8 hover:bg-black/14 font-semibold text-[11px] sm:text-[10px] cursor-pointer transition-colors"
                    title="Copy tổng các khoản chi âm (số dương)"
                  >
                    {copiedSumKind === 'expense'
                      ? 'Đã copy chi'
                      : `Chi: ${formatTableMoneyVNDMillion(summary.expenseAbsMillion)}`}
                  </button>
                </>
              ) : summary.hasNegativeOnly ? (
                <span className="font-bold">
                  Tổng chi: {formatTableMoneyVNDMillion(summary.expenseAbsMillion)}
                </span>
              ) : (
                <span className="font-bold">
                  Gợi ý tổng: {formatTableMoneyVNDMillion(summary.netMillion)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const copyTarget = summary.hasNegativeOnly
                    ? summary.expenseAbsMillion
                    : summary.netMillion;
                  void handleCopySuggestedAmount(copyTarget, 'net');
                }}
                className="min-h-[32px] sm:min-h-0 px-2.5 py-1 sm:px-1.5 sm:py-0.5 rounded-lg sm:rounded-md bg-black/10 hover:bg-black/18 font-bold text-[11px] sm:text-[10px] inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Copy số tổng (triệu) để dán vào ô Chi tiêu / Máy tính"
                aria-label="Copy tổng gợi ý"
              >
                {copiedSumKind === 'net' ? (
                  <>
                    <Check className="w-3 h-3 sm:w-2.5 sm:h-2.5 text-emerald-700" />
                    <span>Đã copy</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
                    <span>
                      Copy {summary.hasNegativeOnly ? summary.expenseAbsMillion : summary.netMillion}
                    </span>
                  </>
                )}
              </button>

              {summary.items.length > 1 && (
                <button
                  type="button"
                  onClick={() => { setShowBreakdown((prev) => !prev); }}
                  className="min-h-[32px] sm:min-h-0 px-2 py-1 sm:px-1.5 sm:py-0.5 rounded-lg sm:rounded-md bg-black/5 hover:bg-black/12 text-[11px] sm:text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                  title="Xem & bật/tắt từng khoản nhận diện được"
                  aria-label="Xem chi tiết các khoản"
                >
                  <span>{summary.includedCount}/{summary.items.length}</span>
                  {showBreakdown ? (
                    <ChevronUp className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                  )}
                </button>
              )}
            </div>
          </div>

          {showBreakdown && summary.items.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5 sm:gap-1">
              {summary.items.map((item) => {
                const isChecked = toggledOverrides[item.id] ?? item.includedByDefault;
                const signedStr =
                  item.amountMillion >= 0
                    ? `+${formatTableMoneyVNDMillion(item.amountMillion)}`
                    : `-${formatTableMoneyVNDMillion(item.absMillion)}`;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setToggledOverrides((prev) => ({
                        ...prev,
                        [item.id]: !isChecked,
                      }));
                    }}
                    className={`min-h-[30px] sm:min-h-0 inline-flex items-center gap-1 px-2 py-1 sm:px-1.5 sm:py-0.5 rounded-lg sm:rounded-md text-[11px] sm:text-[10px] border transition cursor-pointer ${
                      isChecked
                        ? 'bg-white/75 border-black/15 font-semibold'
                        : 'bg-black/5 border-black/10 opacity-55 line-through'
                    }`}
                    title={
                      item.isSubBreakdown
                        ? 'Khoản con ("trong đó") — mặc định không cộng trùng; bấm để bật/tắt'
                        : 'Bấm để bật/tắt khoản này khỏi tổng gợi ý'
                    }
                  >
                    <span>{isChecked ? '☑' : '☐'}</span>
                    <span>{signedStr}</span>
                    {item.lineLabel !== 'Khoản mục' && (
                      <span className="opacity-70 max-w-[110px] truncate">· {item.lineLabel}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface QuickNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({ isOpen, onClose }) => {
  const { notes, actorName, addNote, updateNoteText, changeColor, togglePin, deleteNote, restoreNote } =
    useQuickNotesState();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const composeRef = useRef<HTMLTextAreaElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const lastScannedFileRef = useRef<Blob | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  const readSavedDraft = () => {
    try {
      return localStorage.getItem('family_quick_note_draft') || '';
    } catch {
      return '';
    }
  };
  const readSavedColor = (): StickyColor => {
    try {
      const saved = localStorage.getItem('family_quick_note_color') as StickyColor | null;
      return saved && saved in STICKY_COLORS ? saved : 'amber';
    } catch {
      return 'amber';
    }
  };
  const readEnterToSend = (): boolean => {
    try {
      return localStorage.getItem('family_quick_note_enter_send') === '1';
    } catch {
      return false;
    }
  };

  const [draft, setDraftState] = useState(readSavedDraft);
  const [color, setColorState] = useState<StickyColor>(readSavedColor);
  const [enterToSend, setEnterToSendState] = useState<boolean>(readEnterToSend);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pinned'>('all');
  const [lastDeleted, setLastDeleted] = useState<QuickNoteItem | null>(null);

  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgressInfo | null>(null);
  const [scanResult, setScanResult] = useState<ScannedReceiptResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [hasGeminiKey, setHasGeminiKey] = useState(() => Boolean(getActiveGeminiApiKey()));

  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const setDraft = useCallback((val: string) => {
    draftRef.current = val;
    setDraftState(val);
    try {
      localStorage.setItem('family_quick_note_draft', val);
    } catch {
      // ignore
    }
  }, []);
  const setColor = useCallback((c: StickyColor) => {
    setColorState(c);
    try {
      localStorage.setItem('family_quick_note_color', c);
    } catch {
      // ignore
    }
  }, []);
  const toggleEnterToSend = useCallback(() => {
    setEnterToSendState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('family_quick_note_enter_send', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);
  const { particles, triggerBurst } = useLoveBurst();

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    // Chỉ tự focus ô viết trên desktop (chuột/bàn phím cứng) để tránh bật bàn phím ảo che màn hình điện thoại
    const isCoarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    if (isCoarsePointer) return undefined;
    const t = window.setTimeout(() => {
      if (!dialogRef.current?.contains(document.activeElement)) {
        composeRef.current?.focus();
      }
    }, 60);
    return () => {
      window.clearTimeout(t);
    };
  }, [isOpen]);

  const handleClose = useCallback(() => {
    // Commit active StickyCard textarea before starting exit transition (handles Escape/X/backdrop)
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onClose();
  }, [onClose]);

  const clearReceiptAttachment = useCallback(() => {
    lastScannedFileRef.current = null;
    setReceiptPreviewUrl(null);
    setScanProgress(null);
    setScanResult(null);
    setScanError(null);
  }, []);

  const handleScanReceiptFile = useCallback(
    async (file: Blob, preferredEngine: 'auto' | 'gemini' | 'offline_ocr' = 'auto') => {
      lastScannedFileRef.current = file;
      setIsScanningReceipt(true);
      setScanError(null);
      setScanResult(null);
      setScanProgress({
        stage: 'preparing',
        percent: 5,
        message: 'Đang chuẩn bị ảnh hóa đơn...',
      });

      try {
        const { prepared, result } = await scanReceiptImage({
          file,
          preferredEngine,
          onProgress: (info) => {
            setScanProgress(info);
          },
        });
        setReceiptPreviewUrl(prepared.previewDataUrl);
        setScanResult(result);

        const currentDraft = draftRef.current.trim();
        if (!currentDraft) {
          setDraft(result.formattedNote);
        } else if (!currentDraft.includes(result.formattedNote)) {
          setDraft(`${currentDraft}\n${result.formattedNote}`);
        }
      } catch (err) {
        setScanError((err as Error)?.message || 'Không thể nhận diện hóa đơn từ ảnh này.');
      } finally {
        setIsScanningReceipt(false);
        setScanProgress(null);
      }
    },
    [setDraft]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void handleScanReceiptFile(file, 'auto');
  };

  const commitDraft = useCallback(() => {
    if (addNote(draft, color)) {
      setDraft('');
      clearReceiptAttachment();
      triggerBurst();
      return true;
    }
    return false;
  }, [addNote, draft, color, setDraft, clearReceiptAttachment, triggerBurst]);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    commitDraft();
  };

  const draftAnalysis = useMemo(() => analyzeNoteMoney(draft), [draft]);

  const handleInsertTimestamp = () => {
    const stamp = formatTimestampInsertText();
    const nextDraft = !draft.trim()
      ? `${stamp}\n`
      : draft.endsWith('\n')
        ? `${draft}${stamp}\n`
        : `${draft}\n${stamp}\n`;
    setDraft(nextDraft);
    window.setTimeout(() => {
      composeRef.current?.focus();
    }, 0);
  };

  const handleDeleteWithUndo = useCallback((id: string) => {
    const deletedItem = notes.find((n) => n.id === id) || null;
    deleteNote(id);
    if (!deletedItem) return;
    setLastDeleted(deletedItem);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => {
      undoTimerRef.current = null;
      setLastDeleted(null);
    }, 5000);
  }, [notes, deleteNote]);

  const handleUndoDelete = useCallback(() => {
    if (!lastDeleted) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    restoreNote(lastDeleted);
    setLastDeleted(null);
  }, [lastDeleted, restoreNote]);

  const pinnedCount = useMemo(() => notes.filter((n) => Boolean(n.pinned)).length, [notes]);
  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (filterMode === 'pinned' && !n.pinned) return false;
      if (!q) return true;
      return (
        n.text.toLowerCase().includes(q) ||
        n.authorName.toLowerCase().includes(q)
      );
    });
  }, [notes, filterMode, searchQuery]);

  return (
    <>
    <PortalOverlay
      isOpen={isOpen}
      onClose={handleClose}
      zIndexClass="z-[80]"
      backdropClassName="bg-black/45 backdrop-blur-[2px]"
      containerClassName="flex items-end sm:items-center justify-center sm:p-4"
    >
      {({ panelAnimClass }) => (
        <div
          ref={dialogRef}
          aria-label="Sticky Notes Vợ Chồng"
          className={`relative z-10 w-full sm:max-w-3xl h-[92dvh] sm:h-auto sm:max-h-[88dvh] bg-[#faf7f2] rounded-t-3xl sm:rounded-3xl border border-family-accent/20 shadow-family-md flex flex-col overflow-hidden ${panelAnimClass}`}
          onClick={(e) => { e.stopPropagation(); }}
        >
        {/* Mobile sheet grab handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-white shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-stone-300/80" />
        </div>

        {/* Sticky Header */}
        <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-family-accent/12 bg-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-family-accent text-white flex items-center justify-center shrink-0 shadow-2xs">
              <StickyNote className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-serif font-bold text-family-text flex items-center gap-1.5 truncate">
                <span>Sticky Notes Vợ Chồng ({notes.length})</span>
                <HelpTooltip text="Nhắn tin chi tiêu nhanh & nhận biết hóa đơn qua ảnh chụp hoặc hình ảnh. Hỗ trợ dán ảnh (Ctrl+V), chụp camera bill siêu thị/chuyển khoản (AI Gemini nếu có key hoặc OCR tiếng Việt miễn phí trên máy), tự gợi ý tính tổng & đồng bộ Cloud 5s. Phím tắt: Alt+N." />
              </h3>
              <p className="text-[10px] sm:text-[11px] text-family-textMuted truncate">
                Nhắn tin · Quét ảnh/chụp hóa đơn · Tự gợi ý tổng
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline text-[11px] text-family-textMuted font-medium">
              {actorName}
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Đóng Sticky Notes"
              className="p-2.5 sm:p-1.5 rounded-xl text-stone-400 hover:text-family-text hover:bg-family-bgDark/60 transition-colors cursor-pointer"
              title="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Undo Toast after accidental mobile tap delete */}
        {lastDeleted && (
          <div
            role="status"
            aria-live="polite"
            className="px-4 py-2 bg-amber-100/95 border-b border-amber-200 flex items-center justify-between gap-2 text-xs shrink-0"
          >
            <span className="text-amber-950 font-medium truncate">
              Đã xóa ghi chú “{lastDeleted.text.slice(0, 32)}{lastDeleted.text.length > 32 ? '…' : ''}”
            </span>
            <button
              type="button"
              onClick={handleUndoDelete}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Hoàn tác</span>
            </button>
          </div>
        )}

        {/* Unified Scrollable Body: Compose + Receipt Scan + Search/Filter + Sticky Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-[max(1rem,env(safe-area-inset-bottom))]">
          {/* Compose New Sticky Note / Chat + Receipt Photo Scanner */}
          <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 border-b border-stone-200/70 bg-white/75">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => { setIsDraggingOver(false); }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                const droppedFile = Array.from(e.dataTransfer.files).find((f) =>
                  f.type.startsWith('image/')
                );
                if (droppedFile) {
                  void handleScanReceiptFile(droppedFile, 'auto');
                }
              }}
              className={`rounded-2xl border p-3 transition-colors ${STICKY_COLORS[color].card} ${
                isDraggingOver ? 'ring-2 ring-amber-500 border-amber-500' : ''
              }`}
            >
              {/* Hidden accessible file inputs for phone rear camera & image gallery */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileInputChange}
                aria-label="Chụp ảnh hóa đơn bằng camera"
                className="sr-only"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileInputChange}
                aria-label="Chọn hình ảnh hóa đơn"
                className="sr-only"
              />

              <textarea
                ref={composeRef}
                rows={2}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); }}
                onPaste={(e) => {
                  const items = Array.from(e.clipboardData?.items || []);
                  const imageItem = items.find((it) => it.type.startsWith('image/'));
                  const imageFile = imageItem?.getAsFile();
                  if (imageFile) {
                    e.preventDefault();
                    void handleScanReceiptFile(imageFile, 'auto');
                  }
                }}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    commitDraft();
                  } else if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    commitDraft();
                  }
                }}
                placeholder="Nhắn ghi chú chi tiêu hoặc dán/chụp ảnh hóa đơn (Ctrl+V)... VD: 85k ăn trưa"
                aria-label="Viết giấy nhớ mới"
                className="w-full bg-transparent resize-none text-base sm:text-sm font-medium leading-relaxed focus:outline-none placeholder:opacity-55"
              />

              {/* Receipt Image Preview & Scanner Feedback */}
              {(receiptPreviewUrl || isScanningReceipt || scanResult || scanError) && (
                <div
                  role="status"
                  aria-live="polite"
                  className="mt-2 p-2.5 rounded-xl bg-white/80 border border-black/10 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    {receiptPreviewUrl && (
                      <img
                        src={receiptPreviewUrl}
                        alt="Ảnh hóa đơn vừa chọn"
                        className="w-14 h-14 rounded-lg object-cover border border-black/10 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1">
                      {isScanningReceipt && (
                        <>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span className="truncate">
                              {scanProgress?.message || 'Đang nhận diện hóa đơn...'}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-amber-100 overflow-hidden">
                            <div
                              className="h-full bg-amber-500 transition-all duration-200"
                              style={{ width: `${Math.max(10, scanProgress?.percent || 20)}%` }}
                            />
                          </div>
                        </>
                      )}

                      {!isScanningReceipt && scanResult && (
                        <>
                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-bold ${
                                scanResult.engine === 'gemini'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {scanResult.engine === 'gemini' ? (
                                <>
                                  <Sparkles className="w-3 h-3" /> Gemini AI
                                </>
                              ) : (
                                <>OCR Miễn phí</>
                              )}
                            </span>
                            <span className="font-bold text-family-text truncate">
                              {scanResult.merchant}
                              {scanResult.totalMillion > 0
                                ? ` · ${formatTableMoneyVNDMillion(scanResult.totalMillion)}`
                                : ' · Không thấy rõ tổng tiền'}
                            </span>
                          </div>
                          {scanResult.fallbackReason && (
                            <p className="text-[10px] text-amber-800/80">
                              AI tạm bận nên đã quét bằng OCR miễn phí trên máy. Bạn kiểm tra lại số trước khi gửi nhé!
                            </p>
                          )}
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {lastScannedFileRef.current && (
                              <button
                                type="button"
                                onClick={() => {
                                  const file = lastScannedFileRef.current;
                                  if (!file) return;
                                  const nextEngine =
                                    scanResult.engine === 'gemini' ? 'offline_ocr' : hasGeminiKey ? 'gemini' : 'offline_ocr';
                                  void handleScanReceiptFile(file, nextEngine);
                                }}
                                className="px-2 py-0.5 rounded-md bg-black/8 hover:bg-black/14 text-[10px] font-semibold cursor-pointer"
                              >
                                Quét lại ({scanResult.engine === 'gemini' ? 'OCR' : hasGeminiKey ? 'AI' : 'OCR'})
                              </button>
                            )}
                            {!hasGeminiKey && (
                              <button
                                type="button"
                                onClick={() => { setShowKeyInput((prev) => !prev); }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-semibold cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" /> Gắn Gemini Key miễn phí
                              </button>
                            )}
                          </div>
                        </>
                      )}

                      {!isScanningReceipt && scanError && (
                        <div className="text-xs text-rose-700 font-semibold">
                          {scanError}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={clearReceiptAttachment}
                      aria-label="Xóa ảnh hóa đơn đính kèm"
                      className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-black/8 cursor-pointer shrink-0"
                      title="Bỏ ảnh hóa đơn"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {showKeyInput && !hasGeminiKey && (
                    <div className="pt-2 border-t border-black/10 flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                      <input
                        type="password"
                        value={geminiKeyInput}
                        onChange={(e) => { setGeminiKeyInput(e.target.value); }}
                        placeholder="Dán Gemini API Key miễn phí (aistudio.google.com)..."
                        className="flex-1 min-w-[180px] h-9 sm:h-7 px-2.5 rounded-lg border border-indigo-200 bg-white text-base sm:text-[11px] focus:outline-none focus:border-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const trimmed = geminiKeyInput.trim();
                          if (!trimmed) return;
                          localStorage.setItem('gemini_api_key', trimmed);
                          setHasGeminiKey(true);
                          setGeminiKeyInput('');
                          setShowKeyInput(false);
                          if (lastScannedFileRef.current) {
                            void handleScanReceiptFile(lastScannedFileRef.current, 'gemini');
                          }
                        }}
                        className="h-9 sm:h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-[11px] font-bold cursor-pointer"
                      >
                        Lưu & Quét AI
                      </button>
                    </div>
                  )}
                </div>
              )}

              {draftAnalysis.shouldSuggest && (
                <div className="mt-1.5 pt-1.5 border-t border-black/10 flex items-center gap-1.5 flex-wrap text-xs sm:text-[11px]">
                  <Calculator className="w-3.5 h-3.5 sm:w-3 sm:h-3 opacity-70 shrink-0" />
                  {draftAnalysis.hasMixedSigns ? (
                    <span className="font-bold">
                      Gợi ý còn: {formatTableMoneyVNDMillion(draftAnalysis.netMillion)} · Chi:{' '}
                      {formatTableMoneyVNDMillion(draftAnalysis.expenseAbsMillion)}
                    </span>
                  ) : draftAnalysis.hasNegativeOnly ? (
                    <span className="font-bold">
                      Gợi ý tổng chi: {formatTableMoneyVNDMillion(draftAnalysis.expenseAbsMillion)}
                    </span>
                  ) : (
                    <span className="font-bold">
                      Gợi ý tổng: {formatTableMoneyVNDMillion(draftAnalysis.netMillion)}
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-1.5 border-t border-black/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(Object.keys(STICKY_COLORS) as StickyColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => { setColor(c); }}
                      className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full ${STICKY_COLORS[c].dot} cursor-pointer transition-transform ${
                        color === c ? 'ring-2 ring-offset-1 ring-black/40 scale-110' : 'opacity-60 hover:opacity-100'
                      }`}
                      title={STICKY_COLORS[c].label}
                      aria-label={`Chọn màu ${STICKY_COLORS[c].label}`}
                    />
                  ))}
                  <button
                    type="button"
                    onClick={handleInsertTimestamp}
                    className="ml-0.5 min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-xl sm:rounded-lg bg-black/8 hover:bg-black/14 text-xs sm:text-[10px] font-semibold transition-colors cursor-pointer"
                    title="Chèn ngày giờ hiện tại vào nội dung ghi chú"
                    aria-label="Chèn ngày giờ hiện tại"
                  >
                    <Clock className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                    <span>Ngày giờ</span>
                  </button>
                  <button
                    type="button"
                    disabled={isScanningReceipt}
                    onClick={() => { cameraInputRef.current?.click(); }}
                    className="min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-xl sm:rounded-lg bg-amber-900/10 hover:bg-amber-900/18 disabled:opacity-50 text-xs sm:text-[10px] font-bold transition-colors cursor-pointer"
                    title="Chụp ảnh hóa đơn / bill chuyển khoản bằng camera"
                    aria-label="Chụp hóa đơn"
                  >
                    <Camera className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                    <span>Chụp bill</span>
                  </button>
                  <button
                    type="button"
                    disabled={isScanningReceipt}
                    onClick={() => { galleryInputRef.current?.click(); }}
                    className="min-h-[36px] sm:min-h-[28px] inline-flex items-center gap-1 px-2.5 sm:px-2 py-1 sm:py-0.5 rounded-xl sm:rounded-lg bg-amber-900/10 hover:bg-amber-900/18 disabled:opacity-50 text-xs sm:text-[10px] font-bold transition-colors cursor-pointer"
                    title="Chọn ảnh hóa đơn hoặc ảnh chụp chuyển khoản (hoặc dán Ctrl+V)"
                    aria-label="Chọn ảnh hóa đơn"
                  >
                    <ImagePlus className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0" />
                    <span>Ảnh bill</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={enterToSend}
                    onClick={toggleEnterToSend}
                    className={`hidden sm:inline-flex min-h-[28px] items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer border ${
                      enterToSend
                        ? 'bg-family-text text-white border-family-text'
                        : 'bg-white/50 text-black/65 border-black/15 hover:bg-white/80'
                    }`}
                    title="Bật để nhấn Enter gửi nhanh như nhắn tin (tắt nếu muốn Enter xuống dòng nhiều mục)"
                  >
                    <span>Enter gửi</span>
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={!draft.trim() || isScanningReceipt}
                  className="min-h-[40px] sm:min-h-[34px] px-4 sm:px-3.5 py-1.5 rounded-xl bg-family-text hover:bg-black disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ml-auto"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Gửi note</span>
                </button>
              </div>
            </div>
          </form>

          {/* Compact Search & Filter Bar when there are 3+ notes */}
          {notes.length >= 3 && (
            <div className="px-3.5 sm:px-4 pt-3 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[170px]">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); }}
                  placeholder="Tìm trong ghi chú (VD: xăng, sữa, thẻ)..."
                  aria-label="Tìm trong ghi chú"
                  className="w-full min-h-[38px] sm:min-h-[32px] pl-8 pr-7 py-1.5 rounded-xl bg-white border border-stone-200/85 text-base sm:text-xs text-family-text placeholder:text-stone-400 focus:outline-none focus:border-amber-400"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); }}
                    aria-label="Xóa tìm kiếm ghi chú"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="inline-flex bg-white p-0.5 rounded-xl border border-stone-200/85 text-xs sm:text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => { setFilterMode('all'); }}
                  className={`min-h-[34px] sm:min-h-[28px] px-2.5 rounded-lg transition cursor-pointer ${
                    filterMode === 'all' ? 'bg-amber-100 text-amber-900' : 'text-family-textMuted hover:text-family-text'
                  }`}
                >
                  Tất cả ({notes.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setFilterMode('pinned'); }}
                  className={`min-h-[34px] sm:min-h-[28px] px-2.5 rounded-lg transition cursor-pointer ${
                    filterMode === 'pinned' ? 'bg-amber-100 text-amber-900' : 'text-family-textMuted hover:text-family-text'
                  }`}
                >
                  Đã ghim ({pinnedCount})
                </button>
              </div>
            </div>
          )}

          {/* Sticky Notes Board */}
          <div className="p-3.5 sm:p-4">
            {notes.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <StickyNote className="w-8 h-8 text-stone-300 mx-auto" />
                <p className="text-xs font-medium text-family-textMuted">
                  Chưa có tờ giấy nhớ nào. Viết ở trên để dán lên bảng chung!
                </p>
              </div>
            ) : filteredNotes.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <p className="text-xs font-medium text-family-textMuted">
                  Không tìm thấy tờ giấy nhớ nào phù hợp.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterMode('all');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-bold text-family-accent cursor-pointer"
                >
                  Xem tất cả ({notes.length})
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredNotes.map((note) => (
                  <StickyCard
                    key={note.id}
                    note={note}
                    isParentOpen={isOpen}
                    onSaveText={updateNoteText}
                    onChangeColor={changeColor}
                    onTogglePin={togglePin}
                    onDelete={handleDeleteWithUndo}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </PortalOverlay>
    <LoveBurstOverlay particles={particles} />
    </>
  );
};

export const QuickNoteHeaderButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { notes } = useQuickNotesState();

  // Phím tắt Alt+N mở/đóng nhanh Sticky Notes ở mọi màn hình
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <>
      <button
        type="button"
        data-capture-ignore="true"
        onClick={() => { setIsOpen(true); }}
        className="relative inline-flex items-center justify-center gap-1.5 min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 text-amber-900 transition cursor-pointer active:scale-95 shadow-2xs"
        title="Sticky Notes vợ chồng"
        aria-label="Mở Sticky Notes vợ chồng"
      >
        <StickyNote className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600 shrink-0" />
        <span className="hidden sm:inline text-[11px] font-bold">Note</span>
        {notes.length > 0 && (
          <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-extrabold flex items-center justify-center leading-none">
            {notes.length > 99 ? '99+' : notes.length}
          </span>
        )}
      </button>
      <QuickNoteModal isOpen={isOpen} onClose={() => { setIsOpen(false); }} />
    </>
  );
};

export const QuickNotesDashboardWidget: React.FC = () => {
  const { notes, addNote, updateNoteText, changeColor, togglePin, deleteNote } = useQuickNotesState();
  const [draft, setDraft] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { particles, triggerBurst } = useLoveBurst();

  const previewNotes = notes.slice(0, 3);

  const handleQuickAdd = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (addNote(draft, 'amber')) {
      setDraft('');
      triggerBurst();
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5 sm:p-4 shadow-family-xs space-y-3 print:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-amber-500/12 text-amber-700 flex items-center justify-center shrink-0">
              <StickyNote className="w-4 h-4" />
            </span>
            <h3 className="text-xs sm:text-sm font-bold text-family-text flex items-center gap-1.5 truncate">
              Sticky Notes Hai Vợ Chồng
              <HelpTooltip text="Bảng giấy nhớ dán nhanh cho hai vợ chồng. Chạm thẳng vào giấy nhớ để sửa, đồng bộ Cloud 5s." />
            </h3>
          </div>
          <button
            type="button"
            onClick={() => { setIsModalOpen(true); }}
            className="text-[11px] font-bold text-family-accent hover:text-family-accentDark shrink-0 cursor-pointer"
          >
            Mở bảng ({notes.length})
          </button>
        </div>

        <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => { setDraft(e.target.value); }}
            placeholder="Dán nhanh tờ giấy nhớ..."
            className="flex-1 h-9 px-3 bg-[#fef7d6]/60 focus:bg-[#fef7d6] border border-[#f3e19c] rounded-xl text-xs text-family-text placeholder:text-amber-800/50 focus:outline-none focus:border-amber-400 transition"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="h-9 px-3 rounded-xl bg-family-accent hover:bg-family-accentDark disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Dán</span>
          </button>
        </form>

        {previewNotes.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {previewNotes.map((note) => (
              <StickyCard
                key={note.id}
                note={note}
                onSaveText={updateNoteText}
                onChangeColor={changeColor}
                onTogglePin={togglePin}
                onDelete={deleteNote}
              />
            ))}
          </div>
        )}
      </div>

      <QuickNoteModal isOpen={isModalOpen} onClose={() => { setIsModalOpen(false); }} />
      <LoveBurstOverlay particles={particles} />
    </>
  );
};
