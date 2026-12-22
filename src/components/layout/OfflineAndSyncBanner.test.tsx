import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OfflineAndSyncBanner } from './OfflineAndSyncBanner';
import { useAppContext } from '../../context/AppContext';
import { formatExactVietnameseDateTime } from '../../utils/activityLog';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('OfflineAndSyncBanner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays partner name and exact Vietnamese date/time in top-right sync toast', () => {
    const syncIso = '2026-12-22T16:47:15.000Z';
    const expectedTime = formatExactVietnameseDateTime(syncIso);

    (useAppContext as any).mockReturnValue({
      lastPartnerSync: {
        by: 'Vợ (Diệu Hồng)',
        at: syncIso,
      },
    });

    render(<OfflineAndSyncBanner />);

    expect(screen.getByText('Đồng bộ thời gian thực')).toBeInTheDocument();
    expect(screen.getByText('Vợ (Diệu Hồng)')).toBeInTheDocument();
    expect(screen.getAllByText(expectedTime).length).toBeGreaterThanOrEqual(2);
  });
});
