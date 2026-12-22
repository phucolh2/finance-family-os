import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { LoveCorner } from './LoveCorner';
import { useAppContext } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

describe('LoveCorner modal mobile & desktop dismissal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as ReturnType<typeof vi.fn>).mockReturnValue({
      user: { uid: 'u1', email: 'test@example.com' },
    });
    (useAppContext as ReturnType<typeof vi.fn>).mockReturnValue({
      state: {
        profile: { husbandName: 'Hoài Phước', wifeName: 'Diệu Hồng' },
        toolConfigs: {
          loveCorner: {
            notes: [],
            accountMapping: {},
            lastViewed: {},
            specialDates: [],
          },
        },
      },
      updateToolConfig: vi.fn(),
      pushSystemLog: vi.fn(),
    });
  });

  it('opens from header button and closes cleanly when tapping mobile close button or backdrop', () => {
    vi.useFakeTimers();
    try {
      render(<LoveCorner variant="header" />);

      const trigger = screen.getByRole('button', { name: /Góc Yêu Thương/i });
      fireEvent.click(trigger);

      expect(screen.getByRole('dialog')).toBeInTheDocument();

      const closeButtons = screen.getAllByRole('button', { name: 'Đóng Góc Yêu Thương' });
      expect(closeButtons.length).toBeGreaterThanOrEqual(2);

      // Tap mobile close button
      fireEvent.click(closeButtons[0]);
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Re-open and tap backdrop
      fireEvent.click(trigger);
      const dialog = screen.getByRole('dialog');
      fireEvent.click(dialog);
      act(() => {
        vi.advanceTimersByTime(300);
      });

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
