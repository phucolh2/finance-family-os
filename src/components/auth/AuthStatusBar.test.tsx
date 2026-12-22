import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthStatusBar } from './AuthStatusBar';
import { useAuth } from '../../context/AuthContext';
import { useAppContext } from '../../context/AppContext';
import { formatExactVietnameseDateTime, formatCompactSyncDateTime } from '../../utils/activityLog';

vi.mock('../../context/AuthContext', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('AuthStatusBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays exact last sync date and time in the top-right Cloud pill', () => {
    const syncIso = '2026-12-22T16:47:15.000Z';
    const fullTime = formatExactVietnameseDateTime(syncIso);
    const compactTime = formatCompactSyncDateTime(syncIso);

    (useAuth as any).mockReturnValue({
      user: { displayName: 'Hoài Phước', email: 'test@example.com' },
      loading: false,
      isFirebaseEnabled: true,
      signInWithGoogle: vi.fn(),
      logout: vi.fn(),
    });

    (useAppContext as any).mockReturnValue({
      syncStatus: 'synced',
      lastSaved: syncIso,
      lastPartnerSync: { by: 'Vợ (Diệu Hồng)', at: syncIso },
    });

    render(<AuthStatusBar />);

    expect(screen.getByText('Cloud')).toBeInTheDocument();
    expect(screen.getByText(fullTime)).toBeInTheDocument();
    expect(screen.getByText(compactTime)).toBeInTheDocument();
  });
});
