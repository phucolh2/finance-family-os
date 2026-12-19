import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import {
  QuickNoteHeaderButton,
  QuickNotesDashboardWidget,
  normalizeQuickNotes,
  sortQuickNotes,
  type QuickNoteItem,
} from './QuickNoteDrawer';
import { useAppContext } from '../../context/AppContext';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('QuickNoteDrawer Sticky Notes', () => {
  const mockUpdateToolConfig = vi.fn();

  const sampleNotes: QuickNoteItem[] = [
    {
      id: 'n1',
      text: 'Chuyển 2 triệu tiền điện',
      color: 'sky',
      author: 'husband',
      authorName: 'Hoài Phước',
      createdAt: 1000,
      pinned: false,
    },
    {
      id: 'n2',
      text: 'Mua sữa cho con',
      color: 'amber',
      author: 'wife',
      authorName: 'Diệu Hồng',
      createdAt: 2000,
      pinned: true,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    (useAppContext as any).mockReturnValue({
      state: {
        profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng' },
        toolConfigs: { quick_notes: { notes: sampleNotes } },
      },
      updateToolConfig: mockUpdateToolConfig,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('sorts pinned sticky notes first, then newest first', () => {
    const sorted = sortQuickNotes(sampleNotes);
    expect(sorted.map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(sortQuickNotes(null as any)).toEqual([]);
  });

  it('handles corrupted or non-array quick_notes data safely without crashing', () => {
    expect(normalizeQuickNotes('corrupted')).toEqual([]);
    expect(normalizeQuickNotes([{ id: '', text: 'invalid' }, { id: 'ok', text: 'Hợp lệ' }])).toHaveLength(1);

    (useAppContext as any).mockReturnValue({
      state: {
        profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng' },
        toolConfigs: { quick_notes: { notes: 'not-an-array' } },
      },
      updateToolConfig: mockUpdateToolConfig,
    });

    render(<QuickNoteHeaderButton />);
    fireEvent.click(screen.getByTitle('Sticky Notes vợ chồng'));
    expect(screen.getByText(/Chưa có tờ giấy nhớ nào/i)).toBeInTheDocument();
  });

  it('renders QuickNoteHeaderButton with count badge and opens Sticky Notes board via portal', () => {
    render(<QuickNoteHeaderButton />);
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Sticky Notes vợ chồng'));
    expect(screen.getByText(/Sticky Notes Vợ Chồng/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Mua sữa cho con')).toBeInTheDocument();
  });

  it('pins a new sticky note from QuickNotesDashboardWidget and persists via updateToolConfig', () => {
    render(<QuickNotesDashboardWidget />);
    const input = screen.getByPlaceholderText('Dán nhanh tờ giấy nhớ...');
    fireEvent.change(input, { target: { value: 'Cuối tuần đi khám răng' } });
    fireEvent.click(screen.getByRole('button', { name: /^Dán$/i }));

    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(1);
    const [key, payload] = mockUpdateToolConfig.mock.calls[0];
    expect(key).toBe('quick_notes');
    expect(payload.notes[0].text).toBe('Cuối tuần đi khám răng');
    expect(payload.notes[0].color).toBe('amber');
  });

  it('auto-saves sticky note edits on debounce and flushes unblurred edits on Escape', () => {
    vi.useFakeTimers();
    render(<QuickNoteHeaderButton />);
    fireEvent.click(screen.getByTitle('Sticky Notes vợ chồng'));

    const cardInput = screen.getByDisplayValue('Mua sữa cho con');
    fireEvent.focus(cardInput);
    fireEvent.change(cardInput, { target: { value: 'Mua 2 hộp sữa cho con' } });

    // Debounce saves without needing blur
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(1);
    expect(mockUpdateToolConfig.mock.calls[0][1].notes.find((n: QuickNoteItem) => n.id === 'n2')?.text).toBe(
      'Mua 2 hộp sữa cho con'
    );

    // Edit again and immediately press Escape without waiting for debounce or blur
    fireEvent.change(cardInput, { target: { value: 'Mua 3 hộp sữa cho con' } });
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(2);
    expect(mockUpdateToolConfig.mock.calls[1][1].notes.find((n: QuickNoteItem) => n.id === 'n2')?.text).toBe(
      'Mua 3 hộp sữa cho con'
    );
  });

  it('does not lose earlier edits when two mutations happen before React re-renders, and never resurrects deleted notes', () => {
    render(<QuickNoteHeaderButton />);
    fireEvent.click(screen.getByTitle('Sticky Notes vợ chồng'));

    const cardInput = screen.getByDisplayValue('Chuyển 2 triệu tiền điện');
    fireEvent.focus(cardInput);
    fireEvent.change(cardInput, { target: { value: 'Chuyển 2.5 triệu tiền điện' } });
    fireEvent.blur(cardInput);

    // Immediately click Pin on the same card in the same render cycle before parent state updates
    const pinButtons = screen.getAllByRole('button', { name: 'Ghim giấy nhớ' });
    fireEvent.click(pinButtons[0]);

    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(2);
    const secondPayload = mockUpdateToolConfig.mock.calls[1][1].notes;
    const updatedN1 = secondPayload.find((n: QuickNoteItem) => n.id === 'n1');
    expect(updatedN1.text).toBe('Chuyển 2.5 triệu tiền điện');
    expect(updatedN1.pinned).toBe(true);

    // Edit again then delete without blur -> unmount must not resurrect deleted note
    fireEvent.focus(cardInput);
    fireEvent.change(cardInput, { target: { value: 'Sắp bị xóa' } });
    const deleteButtons = screen.getAllByRole('button', { name: 'Xóa giấy nhớ' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(3);
    const afterDelete = mockUpdateToolConfig.mock.calls[2][1].notes;
    expect(afterDelete.find((n: QuickNoteItem) => n.id === 'n1')).toBeUndefined();
  });

  it('persists draft & selected color across exit/remount and submits via Ctrl+Enter or toggles via Alt+N', () => {
    const { unmount } = render(<QuickNoteHeaderButton />);
    fireEvent.keyDown(window, { key: 'n', altKey: true });

    const composeInput = screen.getByLabelText('Viết giấy nhớ mới');
    fireEvent.click(screen.getByRole('button', { name: 'Chọn màu Hồng phấn' }));
    fireEvent.change(composeInput, { target: { value: 'Nháp chưa kịp dán' } });

    // Simulate closing/reloading page before submitting
    unmount();

    render(<QuickNoteHeaderButton />);
    fireEvent.keyDown(window, { key: 'n', altKey: true });
    const restoredInput = screen.getByLabelText('Viết giấy nhớ mới');
    expect(restoredInput).toHaveValue('Nháp chưa kịp dán');

    fireEvent.keyDown(restoredInput, { key: 'Enter', ctrlKey: true });
    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(1);
    const created = mockUpdateToolConfig.mock.calls[0][1].notes[0];
    expect(created.text).toBe('Nháp chưa kịp dán');
    expect(created.color).toBe('rose');
    expect(localStorage.getItem('family_quick_note_draft')).toBe('');
  });
});
