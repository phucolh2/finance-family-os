import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickNoteHeaderButton, QuickNotesDashboardWidget, sortQuickNotes, type QuickNoteItem } from './QuickNoteDrawer';
import { useAppContext } from '../../context/AppContext';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('QuickNoteDrawer & Dashboard Widget', () => {
  const mockUpdateToolConfig = vi.fn();
  const mockPushSystemLog = vi.fn();

  const sampleNotes: QuickNoteItem[] = [
    {
      id: 'n1',
      text: 'Chuyển 2 triệu tiền điện',
      category: 'money',
      author: 'husband',
      authorName: 'Hoài Phước',
      createdAt: 1000,
      done: false,
      pinned: false,
    },
    {
      id: 'n2',
      text: 'Mua sữa cho con',
      category: 'todo',
      author: 'wife',
      authorName: 'Diệu Hồng',
      createdAt: 2000,
      done: false,
      pinned: true,
    },
    {
      id: 'n3',
      text: 'Đã đóng học phí',
      category: 'todo',
      author: 'husband',
      authorName: 'Hoài Phước',
      createdAt: 3000,
      done: true,
      pinned: false,
    },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    (useAppContext as any).mockReturnValue({
      state: {
        profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng' },
        toolConfigs: { quick_notes: { notes: sampleNotes } },
      },
      updateToolConfig: mockUpdateToolConfig,
      pushSystemLog: mockPushSystemLog,
    });
  });

  it('sorts pending pinned notes first, then newer pending, then done notes', () => {
    const sorted = sortQuickNotes(sampleNotes);
    expect(sorted.map((n) => n.id)).toEqual(['n2', 'n1', 'n3']);
  });

  it('renders QuickNoteHeaderButton with pending count badge and opens drawer on click', () => {
    render(<QuickNoteHeaderButton />);
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Giấy nhớ nhanh vợ chồng'));
    expect(screen.getByText('Giấy Nhớ Nhanh Vợ Chồng')).toBeInTheDocument();
    expect(screen.getByText('Mua sữa cho con')).toBeInTheDocument();
  });

  it('adds a new note from QuickNotesDashboardWidget and persists via updateToolConfig', () => {
    render(<QuickNotesDashboardWidget />);
    const input = screen.getByPlaceholderText('Ghi tạm nhanh để vợ chồng không quên...');
    fireEvent.change(input, { target: { value: 'Cuối tuần đi khám răng' } });
    fireEvent.click(screen.getByRole('button', { name: /Lưu/i }));

    expect(mockUpdateToolConfig).toHaveBeenCalledTimes(1);
    const [key, payload] = mockUpdateToolConfig.mock.calls[0];
    expect(key).toBe('quick_notes');
    expect(payload.notes[0].text).toBe('Cuối tuần đi khám răng');
    expect(payload.notes[0].done).toBe(false);
  });
});
