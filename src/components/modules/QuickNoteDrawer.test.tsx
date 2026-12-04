import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QuickNoteHeaderButton, QuickNotesDashboardWidget, sortQuickNotes, type QuickNoteItem } from './QuickNoteDrawer';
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
    (useAppContext as any).mockReturnValue({
      state: {
        profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng' },
        toolConfigs: { quick_notes: { notes: sampleNotes } },
      },
      updateToolConfig: mockUpdateToolConfig,
    });
  });

  it('sorts pinned sticky notes first, then newest first', () => {
    const sorted = sortQuickNotes(sampleNotes);
    expect(sorted.map((n) => n.id)).toEqual(['n2', 'n1']);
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
});
