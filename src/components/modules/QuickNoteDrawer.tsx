import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  StickyNote,
  Plus,
  Check,
  Pin,
  Trash2,
  X,
  Sparkles,
  CheckCheck,
  Pencil,
} from 'lucide-react';
import { useAppContext } from '../../context/AppContext';
import { getActiveActor } from '../../config/familyMembers';
import { HelpTooltip } from '../ui/HelpTooltip';

export type QuickNoteCategory = 'todo' | 'money' | 'discuss';

export interface QuickNoteItem {
  id: string;
  text: string;
  category: QuickNoteCategory;
  author: 'husband' | 'wife';
  authorName: string;
  createdAt: number;
  done: boolean;
  pinned?: boolean;
}

const CATEGORY_META: Record<
  QuickNoteCategory,
  { label: string; badgeClass: string; dotClass: string }
> = {
  todo: {
    label: 'Việc cần nhớ',
    badgeClass: 'bg-amber-100/90 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  money: {
    label: 'Nhớ thu/chi',
    badgeClass: 'bg-emerald-100/90 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  discuss: {
    label: 'Bàn chung',
    badgeClass: 'bg-indigo-100/90 text-indigo-800 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
};

export function sortQuickNotes(notes: QuickNoteItem[]): QuickNoteItem[] {
  return [...notes].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}

function formatRelativeNoteTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  return new Date(ts).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

function useQuickNotesState() {
  const { state, updateToolConfig, pushSystemLog } = useAppContext();
  const actor = getActiveActor();
  const husbandName = state.profile?.husbandName || 'Chồng';
  const wifeName = state.profile?.wifeName || 'Vợ';
  const actorName = actor === 'husband' ? husbandName : wifeName;

  const rawNotes = (state.toolConfigs?.quick_notes?.notes as QuickNoteItem[] | undefined) || [];
  const notes = useMemo(() => sortQuickNotes(rawNotes), [rawNotes]);
  const pendingNotes = useMemo(() => notes.filter((n) => !n.done), [notes]);

  const persistNotes = (next: QuickNoteItem[], logAction?: string) => {
    updateToolConfig('quick_notes', {
      ...(state.toolConfigs?.quick_notes || {}),
      notes: next,
      updatedAt: Date.now(),
    });
    if (logAction && pushSystemLog) {
      pushSystemLog('CẬP_NHẬT', 'Giấy nhớ', logAction);
    }
  };

  const addNote = (text: string, category: QuickNoteCategory = 'todo') => {
    const trimmed = text.trim();
    if (!trimmed) return false;
    const item: QuickNoteItem = {
      id: `qn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: trimmed,
      category,
      author: actor,
      authorName: actorName,
      createdAt: Date.now(),
      done: false,
      pinned: false,
    };
    persistNotes([item, ...rawNotes], `${actorName} ghi nhớ: "${trimmed.slice(0, 40)}"`);
    return true;
  };

  const toggleDone = (id: string) => {
    const next = rawNotes.map((n) => (n.id === id ? { ...n, done: !n.done } : n));
    persistNotes(next);
  };

  const togglePin = (id: string) => {
    const next = rawNotes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n));
    persistNotes(next);
  };

  const updateNoteText = (id: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const next = rawNotes.map((n) => (n.id === id ? { ...n, text: trimmed } : n));
    persistNotes(next);
  };

  const deleteNote = (id: string) => {
    const next = rawNotes.filter((n) => n.id !== id);
    persistNotes(next);
  };

  const clearDone = () => {
    const next = rawNotes.filter((n) => !n.done);
    persistNotes(next, `${actorName} đã dọn các ghi chú hoàn thành`);
  };

  return {
    notes,
    pendingNotes,
    actorName,
    addNote,
    toggleDone,
    togglePin,
    updateNoteText,
    deleteNote,
    clearDone,
  };
}

interface QuickNoteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickNoteModal: React.FC<QuickNoteModalProps> = ({ isOpen, onClose }) => {
  const {
    notes,
    pendingNotes,
    actorName,
    addNote,
    toggleDone,
    togglePin,
    updateNoteText,
    deleteNote,
    clearDone,
  } = useQuickNotesState();

  const [draft, setDraft] = useState('');
  const [category, setCategory] = useState<QuickNoteCategory>('todo');
  const [filter, setFilter] = useState<'pending' | 'done' | 'all'>('pending');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  if (!isOpen) return null;

  const doneCount = notes.length - pendingNotes.length;
  const visibleNotes = notes.filter((n) => {
    if (filter === 'pending') return !n.done;
    if (filter === 'done') return n.done;
    return true;
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (addNote(draft, category)) {
      setDraft('');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[80] bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg h-[82dvh] sm:h-auto sm:max-h-[85vh] bg-white rounded-t-3xl sm:rounded-3xl border border-family-accent/20 shadow-family-md flex flex-col overflow-hidden tabular-nums"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-stone-100 bg-amber-50/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 flex items-center justify-center shrink-0">
              <StickyNote className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-serif font-bold text-family-text flex items-center gap-1.5">
                Giấy Nhớ Nhanh Vợ Chồng
                <HelpTooltip text="Nơi ghi tạm các việc cần làm, khoản nhớ thu/chi hoặc ý tưởng bàn chung. Tự động đồng bộ 2 máy Chồng ↔ Vợ." />
              </h3>
              <p className="text-[11px] text-family-textMuted truncate">
                Đang ghi với tên <strong className="text-family-text">{actorName}</strong> • {pendingNotes.length} việc chờ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-white transition-colors cursor-pointer"
            title="Đóng giấy nhớ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Add Form */}
        <form onSubmit={handleSubmit} className="p-3.5 sm:p-4 border-b border-stone-100 bg-white space-y-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ghi nhanh để không quên... (VD: Chiều chuyển 2 triệu tiền điện)"
              autoFocus
              className="flex-1 h-10 px-3.5 bg-stone-50 focus:bg-white border border-stone-200/90 rounded-xl text-xs sm:text-sm text-family-text placeholder:text-family-textLight focus:outline-none focus:border-family-accent focus:ring-4 focus:ring-family-accent/10 transition-all"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="h-10 px-3.5 rounded-xl bg-family-accent hover:bg-family-accentDark disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Ghi</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {(Object.keys(CATEGORY_META) as QuickNoteCategory[]).map((catKey) => {
                const meta = CATEGORY_META[catKey];
                const isSelected = category === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    onClick={() => setCategory(catKey)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? meta.badgeClass + ' shadow-2xs'
                        : 'bg-white text-family-textMuted border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Filter Bar */}
        <div className="px-4 py-2 border-b border-stone-100 bg-stone-50/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            {[
              { id: 'pending' as const, label: `Đang chờ (${pendingNotes.length})` },
              { id: 'done' as const, label: `Đã xong (${doneCount})` },
              { id: 'all' as const, label: `Tất cả (${notes.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-family-accent shadow-2xs font-bold'
                    : 'text-family-textMuted hover:text-family-text'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {doneCount > 0 && (
            <button
              type="button"
              onClick={clearDone}
              className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 cursor-pointer"
              title="Xóa tất cả ghi chú đã hoàn thành"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Dọn việc xong
            </button>
          )}
        </div>

        {/* Notes List */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2">
          {visibleNotes.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <StickyNote className="w-8 h-8 text-stone-300 mx-auto" />
              <p className="text-xs font-medium text-family-textMuted">
                {filter === 'pending'
                  ? 'Tuyệt vời! Chưa có việc gì đang chờ.'
                  : 'Chưa có ghi chú nào trong mục này.'}
              </p>
            </div>
          ) : (
            visibleNotes.map((note) => {
              const meta = CATEGORY_META[note.category] || CATEGORY_META.todo;
              const isEditing = editingId === note.id;

              return (
                <div
                  key={note.id}
                  className={`p-3 rounded-2xl border transition-all flex items-start gap-2.5 group ${
                    note.done
                      ? 'bg-stone-50/70 border-stone-200/60 opacity-65'
                      : note.pinned
                        ? 'bg-amber-50/50 border-amber-200 shadow-2xs'
                        : 'bg-white border-stone-200/80 hover:border-family-accent/30'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleDone(note.id)}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      note.done
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : 'border-stone-300 hover:border-family-accent bg-white'
                    }`}
                    title={note.done ? 'Đánh dấu chưa xong' : 'Đánh dấu đã xong'}
                  >
                    {note.done && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              updateNoteText(note.id, editDraft);
                              setEditingId(null);
                            } else if (e.key === 'Escape') {
                              setEditingId(null);
                            }
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1 text-xs bg-white border border-family-accent rounded-lg focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            updateNoteText(note.id, editDraft);
                            setEditingId(null);
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          Lưu
                        </button>
                      </div>
                    ) : (
                      <p
                        className={`text-xs sm:text-sm font-medium leading-snug break-words ${
                          note.done ? 'line-through text-stone-500' : 'text-family-text'
                        }`}
                      >
                        {note.text}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-[10px] text-family-textMuted font-medium">
                        {note.author === 'husband' ? '👨‍💼' : '👩‍💼'} {note.authorName} • {formatRelativeNoteTime(note.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePin(note.id)}
                      className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                        note.pinned
                          ? 'text-amber-600 bg-amber-100/70'
                          : 'text-stone-400 hover:text-amber-600 hover:bg-stone-100'
                      }`}
                      title={note.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(note.id);
                          setEditDraft(note.text);
                        }}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-family-accent hover:bg-stone-100 transition-colors cursor-pointer"
                        title="Sửa ghi chú"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteNote(note.id)}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Xóa ghi chú"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export const QuickNoteHeaderButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { pendingNotes } = useQuickNotesState();

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="relative inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-amber-50/90 hover:bg-amber-100/90 border border-amber-200/80 text-amber-900 transition-all cursor-pointer active:scale-95 shadow-2xs"
        title="Giấy nhớ nhanh vợ chồng"
      >
        <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="hidden sm:inline text-[11px] font-bold">Ghi nhớ</span>
        {pendingNotes.length > 0 && (
          <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-extrabold flex items-center justify-center leading-none">
            {pendingNotes.length > 99 ? '99+' : pendingNotes.length}
          </span>
        )}
      </button>
      <QuickNoteModal isOpen={isOpen} onClose={() => setIsOpen(false)} />
    </>
  );
};

export const QuickNotesDashboardWidget: React.FC = () => {
  const { pendingNotes, addNote, toggleDone } = useQuickNotesState();
  const [draft, setDraft] = useState('');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const previewNotes = pendingNotes.slice(0, 3);

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (addNote(draft, 'todo')) {
      setDraft('');
    }
  };

  return (
    <>
      <div className="bg-white rounded-2xl border border-amber-200/80 p-3.5 sm:p-4 shadow-family-xs space-y-3 print:hidden tabular-nums">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-amber-500/12 text-amber-700 flex items-center justify-center shrink-0">
              <StickyNote className="w-4 h-4" />
            </span>
            <h3 className="text-xs sm:text-sm font-bold text-family-text flex items-center gap-1.5 truncate">
              Giấy Nhớ Chung Hai Vợ Chồng
              <HelpTooltip text="Ghi tạm nhanh các việc cần nhớ, khoản sắp chi hoặc nội dung cần bàn. Tự đồng bộ Cloud 5s giữa Chồng và Vợ." />
            </h3>
            {pendingNotes.length > 0 && (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full shrink-0">
                {pendingNotes.length} chờ
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            className="text-[11px] font-bold text-family-accent hover:text-family-accentDark shrink-0 cursor-pointer flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            <span>Mở sổ ({pendingNotes.length})</span>
          </button>
        </div>

        {/* 1-tap inline quick input */}
        <form onSubmit={handleQuickAdd} className="flex items-center gap-2">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ghi tạm nhanh để vợ chồng không quên..."
            className="flex-1 h-9 px-3 bg-stone-50 focus:bg-white border border-stone-200/90 rounded-xl text-xs text-family-text placeholder:text-family-textLight focus:outline-none focus:border-family-accent transition-all"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="h-9 px-3 rounded-xl bg-family-accent hover:bg-family-accentDark disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Lưu</span>
          </button>
        </form>

        {previewNotes.length > 0 && (
          <div className="space-y-1.5">
            {previewNotes.map((note) => {
              const meta = CATEGORY_META[note.category] || CATEGORY_META.todo;
              return (
                <div
                  key={note.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-amber-50/40 border border-amber-200/50 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleDone(note.id)}
                      className="w-4 h-4 rounded border border-stone-300 hover:border-emerald-500 bg-white flex items-center justify-center shrink-0 cursor-pointer"
                      title="Đánh dấu đã xong"
                    />
                    {note.pinned && <Pin className="w-3 h-3 text-amber-600 shrink-0" />}
                    <span className="font-medium text-family-text truncate">{note.text}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`hidden sm:inline-block text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <span className="text-[10px] text-family-textMuted">
                      {note.author === 'husband' ? '👨‍💼' : '👩‍💼'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <QuickNoteModal isOpen={isDrawerOpen} onClose={() => setIsDrawerOpen(false)} />
    </>
  );
};
