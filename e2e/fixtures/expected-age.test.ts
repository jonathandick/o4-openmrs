// Checks the scenarios' expected-age helper against the examples in the spec's age rules and
// the date-only examples in O3's own age tests (openmrs-esm-core age-helpers.test.ts, "now"
// 2024-07-30), so a wrong expectation cannot make a wrong app look right.
import { describe, expect, test } from 'vitest';
import { addMonths, expectedAge, parseDate } from './expected-age.js';

const age = (birth: string, today: string) => expectedAge(parseDate(birth), parseDate(today));

describe('expected-age helper (scenario expectations, not app code)', { tags: ['release'] }, () => {
  test('examples in the spec age table', () => {
    expect(age('2024-07-03', '2024-07-30')).toBe('27 days');
    expect(age('2024-07-01', '2024-07-30')).toBe('4 wks, 1 day');
    expect(age('2024-07-02', '2024-07-30')).toBe('4 wks');
    expect(age('2023-06-22', '2024-07-30')).toBe('13 mths, 8 days');
    expect(age('2023-07-30', '2024-07-30')).toBe('12 mths');
    expect(age('2020-06-22', '2024-07-30')).toBe('4 yrs, 1 mth');
    expect(age('2020-07-30', '2024-07-30')).toBe('4 yrs');
    expect(age('2006-07-30', '2024-07-30')).toBe('18 yrs');
  });

  test("O3's own examples that do not depend on time of day", () => {
    const now = '2024-07-30';
    expect(age('2024-07-03', now)).toBe('27 days');
    expect(age('2024-07-02', now)).toBe('4 wks');
    expect(age('2024-07-01', now)).toBe('4 wks, 1 day');
    expect(age('2023-07-29', now)).toBe('12 mths, 1 day');
    expect(age('2023-07-22', now)).toBe('12 mths, 8 days');
    expect(age('2023-06-22', now)).toBe('13 mths, 8 days');
    expect(age('2020-06-22', now)).toBe('4 yrs, 1 mth');
    expect(age('2006-06-22', now)).toBe('18 yrs');
    expect(age('2020-02-29', now)).toBe('4 yrs, 5 mths');
    expect(age('2020-01-01', now)).toBe('4 yrs, 6 mths');
  });

  test('both sides of each boundary', () => {
    expect(age('2026-11-04', '2026-12-02')).toBe('4 wks'); // 28 days
    expect(age('2026-11-05', '2026-12-02')).toBe('27 days');
    expect(age('2025-12-03', '2026-12-02')).toBe('52 wks'); // 364 days, not yet a year
    expect(age('2025-12-04', '2026-12-02')).toBe('51 wks, 6 days');
    expect(age('2025-12-02', '2026-12-02')).toBe('12 mths');
    expect(age('2024-12-03', '2026-12-02')).toBe('23 mths, 30 days');
    expect(age('2024-12-02', '2026-12-02')).toBe('2 yrs');
    expect(age('2008-12-03', '2026-12-02')).toBe('17 yrs, 11 mths');
    expect(age('2008-12-02', '2026-12-02')).toBe('18 yrs');
  });

  test('under 2 days is shown in days, singular for one', () => {
    expect(age('2026-12-02', '2026-12-02')).toBe('0 days');
    expect(age('2026-12-01', '2026-12-02')).toBe('1 day');
    expect(age('2026-10-27', '2026-12-02')).toBe('5 wks, 1 day');
    expect(age('2025-11-01', '2026-12-02')).toBe('13 mths, 1 day');
    expect(age('2021-11-02', '2026-12-02')).toBe('5 yrs, 1 mth');
    expect(age('2025-01-01', '2027-01-01')).toBe('2 yrs');
    expect(age('2023-01-01', '2024-01-01')).toBe('12 mths');
  });

  test('fixture ages from the spec', () => {
    expect(age('2026-11-12', '2026-12-02')).toBe('20 days');
    expect(age('2026-09-20', '2026-12-02')).toBe('10 wks, 3 days');
    expect(age('2025-10-02', '2026-12-02')).toBe('14 mths');
    expect(age('1940-01-01', '2020-06-01')).toBe('80 yrs');
    expect(age('1987-03-14', '2026-12-02')).toBe('39 yrs');
  });

  test('month ends: a month or year completes on the last day of a shorter month', () => {
    expect(addMonths(parseDate('2026-01-31'), 1)).toEqual({ year: 2026, month: 2, day: 28 });
    expect(addMonths(parseDate('2024-02-29'), 12)).toEqual({ year: 2025, month: 2, day: 28 });
    expect(age('2000-02-29', '2023-02-27')).toBe('22 yrs');
    expect(age('2000-02-29', '2023-02-28')).toBe('23 yrs');
    expect(age('2020-02-29', '2023-02-28')).toBe('3 yrs');
    expect(age('2020-02-29', '2023-02-27')).toBe('2 yrs, 11 mths');
  });

  test('birthday today shows the new age', () => {
    expect(age('1987-03-14', '2025-03-13')).toBe('37 yrs');
    expect(age('1987-03-14', '2025-03-14')).toBe('38 yrs');
  });

  test('future date of birth', () => {
    expect(age('2026-12-03', '2026-12-02')).toBe('Invalid date of birth');
  });

  test('difference from O3: a step back that lands before the birth date leaves a remainder of 0', () => {
    expect(age('2024-02-29', '2025-02-28')).toBe('12 mths');
    expect(age('2020-02-29', '2023-02-28')).toBe('3 yrs');
    expect(age('2025-01-31', '2026-02-28')).toBe('13 mths');
    expect(age('2025-01-30', '2026-02-28')).toBe('13 mths');
    expect(age('2024-02-29', '2025-03-01')).toBe('12 mths, 1 day');
  });
});
