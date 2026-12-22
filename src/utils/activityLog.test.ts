import { describe, it, expect } from 'vitest';
import {
  formatExactVietnameseDateTime,
  formatCompactSyncDateTime,
  getActionBadgeMeta,
  getFundingSourceDisplayName,
  getAssetTypeDisplayName,
  getLifeEventOriginLabel,
  prependSystemLog,
  MAX_SYSTEM_LOGS,
} from './activityLog';

describe('activityLog helpers', () => {
  it('formats exact Vietnamese date and time down to seconds including Firestore Timestamp objects', () => {
    const dt = new Date(2026, 11, 22, 23, 47, 8);
    expect(formatExactVietnameseDateTime(dt)).toBe('23:47:08 • 22/12/2026');
    expect(formatCompactSyncDateTime(dt)).toBe('23:47 · 22/12');
    expect(formatExactVietnameseDateTime({ toDate: () => dt })).toBe('23:47:08 • 22/12/2026');
    expect(
      formatExactVietnameseDateTime({ seconds: Math.floor(dt.getTime() / 1000) })
    ).toBe('23:47:08 • 22/12/2026');
    expect(formatExactVietnameseDateTime('')).toBe('');
  });

  it('normalizes raw action strings into readable Vietnamese badges', () => {
    expect(getActionBadgeMeta('PHÂN_TÍCH').label).toBe('Phân tích AI');
    expect(getActionBadgeMeta('XÓA').label).toBe('Đã xóa');
    expect(getActionBadgeMeta('RÚT QUỸ').label).toBe('Rút quỹ');
    expect(getActionBadgeMeta('TẤT TOÁN').label).toBe('Tất toán');
    expect(getActionBadgeMeta('HOÀN TÁC').label).toBe('Hoàn tác');
    expect(getActionBadgeMeta('ĐIỀU CHUYỂN').label).toBe('Chuyển tiền');
  });

  it('translates funding sources, asset classes, and life event origins to Vietnamese', () => {
    expect(getFundingSourceDisplayName('saving')).toBe('Số dư Quỹ Tiết Kiệm & Dự phòng');
    expect(getFundingSourceDisplayName('investment')).toBe('Ngân sách Đầu tư (Chưa có kế hoạch)');
    expect(getAssetTypeDisplayName('stocks')).toBe('Chứng Khoán');
    expect(getAssetTypeDisplayName('real_estate')).toBe('Bất Động Sản');
    expect(getLifeEventOriginLabel('sinking_fund')).toBe('Từ rút Quỹ tích lũy');
    expect(getLifeEventOriginLabel('manual')).toBe('Tạo trực tiếp');
  });

  it('prepends logs in reverse chronological order and enforces MAX_SYSTEM_LOGS', () => {
    const seed = Array.from({ length: MAX_SYSTEM_LOGS }, (_, i) => ({
      id: `log_${i}`,
      timestamp: '2026-12-22T00:00:00.000Z',
      actor: 'Chồng (Hoài Phước)',
      action: 'THÊM MỚI',
      module: 'Đầu tư',
      description: `Log ${i}`,
    }));
    const next = prependSystemLog(seed, {
      actor: 'Vợ (Diệu Hồng)',
      action: 'RÚT QUỸ',
      module: 'Quỹ tích lũy',
      description: 'Rút 14.52 triệu',
    });
    expect(next).toHaveLength(MAX_SYSTEM_LOGS);
    expect(next[0].description).toBe('Rút 14.52 triệu');
    expect(next[0].actor).toBe('Vợ (Diệu Hồng)');
  });
});
