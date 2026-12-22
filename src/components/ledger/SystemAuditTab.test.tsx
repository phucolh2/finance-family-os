import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SystemAuditTab } from './SystemAuditTab';
import { useAppContext } from '../../context/AppContext';
import { DEFAULT_FAMILY_PROFILE } from '../../data/defaultInputs';

vi.mock('../../context/AppContext', () => ({
  useAppContext: vi.fn(),
}));

describe('SystemAuditTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (useAppContext as any).mockReturnValue({
      state: {
        profile: DEFAULT_FAMILY_PROFILE,
        systemLogs: [
          {
            id: 'log_1',
            timestamp: '2026-12-22T17:00:00.000Z',
            actor: '👩‍💼 Vợ (Diệu Hồng)',
            action: 'PHÂN_TÍCH',
            module: 'Quyết định',
            description: 'Diệu Hồng đã nhờ Gemini AI tư vấn phiên: "Đầu tư cổ phiếu"',
          },
          {
            id: 'log_2',
            timestamp: '2026-12-22T17:01:00.000Z',
            actor: '👨‍💼 Chồng (Hoài Phước)',
            action: 'RÚT QUỸ',
            module: 'Quỹ tích lũy',
            description: 'Rút 14.52 triệu từ Quỹ "Tài khoản tại FPTS" (Kỳ T12/2026)',
          },
        ],
      },
      clearSystemLogs: vi.fn(),
    });
  });

  it('renders readable action badges and supports filtering by module and search text', () => {
    render(<SystemAuditTab />);

    expect(screen.getByText('Phân tích AI')).toBeInTheDocument();
    expect(screen.queryByText('PHÂN_TÍCH')).not.toBeInTheDocument();
    expect(screen.getByText('Rút quỹ')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quỹ & Tiết kiệm' }));
    expect(screen.getByText(/Tài khoản tại FPTS/)).toBeInTheDocument();
    expect(screen.queryByText(/Gemini AI tư vấn/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mọi mục' }));
    const searchInput = screen.getByPlaceholderText(/Tìm tên quỹ, sự kiện, số tiền/i);
    fireEvent.change(searchInput, { target: { value: '14.52' } });
    expect(screen.getByText(/14.52 triệu/)).toBeInTheDocument();
    expect(screen.queryByText(/Đầu tư cổ phiếu/)).not.toBeInTheDocument();
  });
});
