import { describe, it, expect } from 'vitest';
import {
  analyzeNoteMoney,
  summarizeNoteMoneyItems,
  formatNoteDateTime,
  formatFullNoteTimestamp,
  formatTimestampInsertText,
} from './noteMoneyParser';

describe('noteMoneyParser', () => {
  it('parses Card 1 (time/date prefix + decimal + compound 5tr215330) accurately', () => {
    const text = '0h50ph 18/12/2026\nTiền mặt 0.271\nTiền ck 5tr215330';
    const res = analyzeNoteMoney(text);

    expect(res.items.map((i) => i.amountMillion)).toEqual([0.271, 5.21533]);
    expect(res.exactNetMillion).toBe(5.48633);
    expect(res.netMillion).toBe(5.486);
    expect(res.shouldSuggest).toBe(true);
  });

  it('ignores Card 2 (card count, statement date, due date — no monetary items)', () => {
    const text = '4 thẻ nợ sao kê 15 hạn cuối thanh toán\nkhoảng ngày 10 hàng tháng';
    const res = analyzeNoteMoney(text);

    expect(res.items).toHaveLength(0);
    expect(res.shouldSuggest).toBe(false);
    expect(res.netMillion).toBe(0);
  });

  it('parses Card 3 ("800k mẹ diễm. trong đó 117k tiền mặt") without double-counting breakdown', () => {
    const text = '800k mẹ diễm. trong đó 117k tiền mặt';
    const res = analyzeNoteMoney(text);

    expect(res.items).toHaveLength(2);
    expect(res.items[0].amountMillion).toBe(0.8);
    expect(res.items[0].includedByDefault).toBe(true);
    expect(res.items[1].amountMillion).toBe(0.117);
    expect(res.items[1].isSubBreakdown).toBe(true);
    expect(res.items[1].includedByDefault).toBe(false);
    expect(res.netMillion).toBe(0.8);

    // Manually toggling on the sub-breakdown includes it cleanly
    const toggled = summarizeNoteMoneyItems(res.items, new Set());
    expect(toggled.netMillion).toBe(0.917);
  });

  it('parses Card 4 (mixed positive pool & chained negative fuel entries -0.05-0.13 - 0.055 -0.055)', () => {
    const text = 'Tiền chung 1.64\nTiền mặt 1tr\nĐổ xăng  -0.05-0.13 - 0.055 -0.055';
    const res = analyzeNoteMoney(text);

    expect(res.items.map((i) => i.amountMillion)).toEqual([1.64, 1, -0.05, -0.13, -0.055, -0.055]);
    expect(res.hasMixedSigns).toBe(true);
    expect(res.positiveMillion).toBe(2.64);
    expect(res.expenseAbsMillion).toBe(0.29);
    expect(res.netMillion).toBe(2.35);
    expect(res.shouldSuggest).toBe(true);
  });

  it('parses Card 5 ("1.33 tr ăn ở cty ck 19 ngày từ 7-31/12" + "-0.35 -0.35") without capturing dates/days', () => {
    const text = '1.33 tr ăn ở cty ck 19 ngày từ 7-31/12\n-0.35 -0.35\nĂn tối';
    const res = analyzeNoteMoney(text);

    expect(res.items.map((i) => i.amountMillion)).toEqual([1.33, -0.35, -0.35]);
    expect(res.hasMixedSigns).toBe(true);
    expect(res.positiveMillion).toBe(1.33);
    expect(res.expenseAbsMillion).toBe(0.7);
    expect(res.netMillion).toBe(0.63);
  });

  it('supports inline expense notes, dot/comma VND, multiplier expressions, bank SMS & multi-item trong đó', () => {
    expect(analyzeNoteMoney('7.21 triệu thẻ TD · 0.73 triệu vợ chi').netMillion).toBe(7.94);
    expect(analyzeNoteMoney('250.000đ + 2 x 150k + 1tr50k + 1ty2').netMillion).toBe(1201.6);
    expect(analyzeNoteMoney('5tr-1tr').netMillion).toBe(4);
    expect(analyzeNoteMoney('Sửa xe -0.5tr').hasNegativeOnly).toBe(true);
    expect(analyzeNoteMoney('Sửa xe -0.5tr').expenseAbsMillion).toBe(0.5);

    // Comma VND bank transfer SMS with balance (Số dư excluded from total)
    const sms = 'TK 0123 -271,000 VND luc 22/12/2026 18:45 SD: 15,200,000 VND ND: WINMART';
    const smsRes = analyzeNoteMoney(sms);
    expect(smsRes.hasNegativeOnly).toBe(true);
    expect(smsRes.expenseAbsMillion).toBe(0.271);

    // Receipt note format with multiple sub-breakdown items doesn't double-count
    const billNote = '🧾 WinMart+ · 18:45 22/12/2026: 0.271 triệu\n(trong đó: Sữa tươi TH 0.085 triệu, Thịt heo 0.186 triệu)';
    const billRes = analyzeNoteMoney(billNote);
    expect(billRes.netMillion).toBe(0.271);
    expect(billRes.items).toHaveLength(3);
  });

  it('formats note date and time clearly for same day, same year, other year, and insert stamp', () => {
    const now = new Date(2026, 11, 19, 11, 25).getTime();
    const todayTs = new Date(2026, 11, 19, 8, 5).getTime();
    const yesterdayTs = new Date(2026, 11, 18, 0, 50).getTime();
    const lastYearTs = new Date(2025, 10, 5, 14, 30).getTime();

    expect(formatNoteDateTime(todayTs, now)).toBe('08:05 · Hôm nay');
    expect(formatNoteDateTime(yesterdayTs, now)).toBe('00:50 · 18/12');
    expect(formatNoteDateTime(lastYearTs, now)).toBe('14:30 · 05/11/2025');
    expect(formatFullNoteTimestamp(yesterdayTs)).toBe('00:50 · 18/12/2026');
    expect(formatTimestampInsertText(new Date(2026, 11, 19, 11, 25))).toBe('11:25 19/12/2026');
  });
});
