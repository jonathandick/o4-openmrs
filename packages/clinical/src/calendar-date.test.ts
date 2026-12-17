import { describe, expect, test } from 'vitest';
import { formatDate, parseOpenmrsDate, todayIn } from './calendar-date.js';

describe('parseOpenmrsDate', () => {
  test('takes the date part as written, whatever the offset', () => {
    expect(parseOpenmrsDate('1987-03-14T00:00:00.000+0000')).toEqual({
      year: 1987,
      month: 3,
      day: 14,
    });
    expect(parseOpenmrsDate('1987-03-14T00:00:00.000+0300')).toEqual({
      year: 1987,
      month: 3,
      day: 14,
    });
    expect(parseOpenmrsDate('1987-03-14')).toEqual({ year: 1987, month: 3, day: 14 });
  });
  test('missing or malformed values give null', () => {
    expect(parseOpenmrsDate(null)).toBeNull();
    expect(parseOpenmrsDate(undefined)).toBeNull();
    expect(parseOpenmrsDate('')).toBeNull();
    expect(parseOpenmrsDate('14/03/1987')).toBeNull();
    expect(parseOpenmrsDate('2025-02-29')).toBeNull();
  });
});

describe('formatDate', () => {
  test('14 Mar 1987', () => {
    expect(formatDate({ year: 1987, month: 3, day: 14 })).toBe('14 Mar 1987');
    expect(formatDate({ year: 2020, month: 6, day: 1 })).toBe('1 Jun 2020');
  });
});

describe('todayIn', () => {
  // 2026-12-02T11:30Z is already 3 Dec in Kiritimati (UTC+14) and still 2 Dec in Pago Pago (UTC-11).
  const now = new Date('2026-12-02T11:30:00Z');
  test('uses the given time zone, not UTC', () => {
    expect(todayIn(now, 'Pacific/Kiritimati')).toEqual({ year: 2026, month: 12, day: 3 });
    expect(todayIn(now, 'Pacific/Pago_Pago')).toEqual({ year: 2026, month: 12, day: 2 });
    expect(todayIn(new Date('2026-12-02T12:30:00Z'), 'Pacific/Pago_Pago')).toEqual({
      year: 2026,
      month: 12,
      day: 2,
    });
  });
});
