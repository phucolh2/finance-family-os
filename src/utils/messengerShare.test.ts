import { describe, it, expect } from 'vitest';
import {
  normalizeMessengerUrl,
  getPartnerMessengerTarget,
  buildCoupleSummaryText,
} from './messengerShare';
import { DEFAULT_FAMILY_PROFILE } from '../data/defaultInputs';

describe('messengerShare utilities', () => {
  it('normalizes messenger usernames, m.me links, and rejects unsafe schemes', () => {
    expect(normalizeMessengerUrl('')).toBe('https://www.messenger.com/');
    expect(normalizeMessengerUrl('dieuhong.1013')).toBe('https://m.me/dieuhong.1013');
    expect(normalizeMessengerUrl('@lhoaiphuoc')).toBe('https://m.me/lhoaiphuoc');
    expect(normalizeMessengerUrl('m.me/myname')).toBe('https://m.me/myname');
    expect(normalizeMessengerUrl('https://m.me/familychat')).toBe('https://m.me/familychat');
    expect(normalizeMessengerUrl('https://www.messenger.com/t/123456')).toBe('https://www.messenger.com/t/123456');
    expect(normalizeMessengerUrl('javascript:alert(1)')).toBe('https://www.messenger.com/');
    expect(normalizeMessengerUrl('https://evil.example.com/phish')).toBe('https://www.messenger.com/');
  });

  it('resolves partner Messenger target based on active actor', () => {
    const profile = {
      ...DEFAULT_FAMILY_PROFILE,
      husbandName: 'Hoài Phước',
      wifeName: 'Diệu Hồng',
      husbandMessenger: 'phuoc_fb',
      wifeMessenger: 'https://m.me/hong_fb',
    };

    const targetForHusband = getPartnerMessengerTarget(profile, 'husband');
    expect(targetForHusband.partnerRole).toBe('wife');
    expect(targetForHusband.partnerName).toBe('Diệu Hồng');
    expect(targetForHusband.url).toBe('https://m.me/hong_fb');
    expect(targetForHusband.isConfigured).toBe(true);

    const targetForWife = getPartnerMessengerTarget(profile, 'wife');
    expect(targetForWife.partnerRole).toBe('husband');
    expect(targetForWife.partnerName).toBe('Hoài Phước');
    expect(targetForWife.url).toBe('https://m.me/phuoc_fb');
  });

  it('builds couple summary text adhering to triệu/tỷ units and optional hidden net worth', () => {
    const visibleText = buildCoupleSummaryText({
      husbandName: 'Hoài Phước',
      wifeName: 'Diệu Hồng',
      month: 12,
      year: 2026,
      income: 85,
      expense: 38.055,
      surplus: 46.945,
      savingsRate: 55.2,
      netWorth: 1500,
      hideNetWorth: false,
      healthScore: 90,
      note: 'Tháng này dư tốt nè vợ ơi ❤️',
    });

    expect(visibleText).toContain('T12/2026');
    expect(visibleText).toContain('38.055 triệu');
    expect(visibleText).toContain('1.5 tỷ');
    expect(visibleText).toContain('Tháng này dư tốt nè vợ ơi ❤️');

    const maskedText = buildCoupleSummaryText({
      husbandName: 'Hoài Phước',
      wifeName: 'Diệu Hồng',
      month: 12,
      year: 2026,
      income: 85,
      expense: 38,
      surplus: 47,
      savingsRate: 55,
      netWorth: 1500,
      hideNetWorth: true,
      healthScore: 90,
    });
    expect(maskedText).not.toContain('Tài sản ròng');
  });
});
