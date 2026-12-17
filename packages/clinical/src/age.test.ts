import dayjs from 'dayjs';
import { describe, expect, test } from 'vitest';
import { ageOn, completedMonths, formatAge, patientAge } from './age.js';
import type { CalendarDate } from './calendar-date.js';

const d = (iso: string): CalendarDate => {
  const [year, month, day] = iso.split('-').map(Number);
  return { year: year ?? NaN, month: month ?? NaN, day: day ?? NaN };
};
const age = (birth: string | null, on: string): string =>
  formatAge(ageOn(birth === null ? null : d(birth), d(on)));

describe("O3's own examples (openmrs-esm-core age-helpers.test.ts, date-only cases)", () => {
  // O3 tests against 2024-07-30; their birth dates are "now minus N days/years".
  const on = '2024-07-30';
  test.each([
    ['27 days', '2024-07-03', '27 days'],
    ['28 days', '2024-07-02', '4 wks'],
    ['29 days', '2024-07-01', '4 wks, 1 day'],
    ['1 year 1 day', '2023-07-29', '12 mths, 1 day'],
    ['1 year 8 days', '2023-07-22', '12 mths, 8 days'],
    ['1 year 38 days', '2023-06-22', '13 mths, 8 days'],
    ['4 years 38 days', '2020-06-22', '4 yrs, 1 mth'],
    ['18 years 38 days', '2006-06-22', '18 yrs'],
    ['born June 2020 (1 Jun)', '2020-06-01', '4 yrs, 1 mth'],
    ['born 29 Feb 2020', '2020-02-29', '4 yrs, 5 mths'],
    ['born 1 Jan 2020', '2020-01-01', '4 yrs, 6 mths'],
  ])('%s', (_label, birth, expected) => {
    expect(age(birth, on)).toBe(expected);
  });
});

describe('age table (spec: find-and-open-patient)', () => {
  test('under 4 weeks: days', () => {
    expect(age('2026-11-12', '2026-12-02')).toBe('20 days');
  });
  test('4 weeks to under 1 year: weeks and days', () => {
    expect(age('2026-09-20', '2026-12-02')).toBe('10 wks, 3 days');
  });
  test('1 to under 2 years: months and days', () => {
    expect(age('2025-10-02', '2026-12-02')).toBe('14 mths');
    expect(age('2025-09-24', '2026-12-02')).toBe('14 mths, 8 days');
  });
  test('2 to under 18 years: years and months', () => {
    expect(age('2021-09-25', '2026-12-02')).toBe('5 yrs, 2 mths');
  });
  test('18 and over: years', () => {
    expect(age('1987-03-14', '2026-12-02')).toBe('39 yrs');
  });
});

describe('boundaries', () => {
  test('born today, and the first two days, are shown in days (O3 would show hours)', () => {
    expect(age('2026-12-02', '2026-12-02')).toBe('0 days');
    expect(age('2026-12-01', '2026-12-02')).toBe('1 day');
  });
  test('27 / 28 days', () => {
    expect(age('2026-11-05', '2026-12-02')).toBe('27 days');
    expect(age('2026-11-04', '2026-12-02')).toBe('4 wks');
  });
  test('51 / 52 weeks: still weeks until the first birthday', () => {
    // 364 days: exactly 52 weeks, the day before the first birthday.
    expect(age('2025-12-03', '2026-12-02')).toBe('52 wks');
    expect(age('2025-12-02', '2026-12-02')).toBe('12 mths');
  });
  test('23 / 24 months', () => {
    // 23 months back from 2 Dec 2026 is 2 Jan 2025; 3 Dec 2024 to 2 Jan 2025 is 30 days.
    expect(age('2024-12-03', '2026-12-02')).toBe('23 mths, 30 days');
    expect(age('2024-12-02', '2026-12-02')).toBe('2 yrs');
  });
  test('17 / 18 years', () => {
    expect(age('2008-12-03', '2026-12-02')).toBe('17 yrs, 11 mths');
    expect(age('2008-12-02', '2026-12-02')).toBe('18 yrs');
  });
  test('singular units', () => {
    expect(age('2026-10-27', '2026-12-02')).toBe('5 wks, 1 day');
    expect(age('2024-11-02', '2026-12-02')).toBe('2 yrs, 1 mth');
    expect(age('2025-11-01', '2026-12-02')).toBe('13 mths, 1 day');
  });
  test('birthday today shows the new age', () => {
    expect(age('1987-03-14', '2025-03-13')).toBe('37 yrs');
    expect(age('1987-03-14', '2025-03-14')).toBe('38 yrs');
  });
});

describe('month ends (as O3: the last day of a shorter month completes the month)', () => {
  test('31 Jan is one month old on 28 Feb in a non-leap year', () => {
    expect(completedMonths(d('2025-01-31'), d('2025-02-27'))).toBe(0);
    expect(completedMonths(d('2025-01-31'), d('2025-02-28'))).toBe(1);
  });
  test('29 Feb: the birthday is 28 Feb in non-leap years', () => {
    expect(age('2000-02-29', '2025-02-27')).toBe('24 yrs');
    expect(age('2000-02-29', '2025-02-28')).toBe('25 yrs');
    expect(age('2000-02-29', '2024-02-29')).toBe('24 yrs');
  });
});

describe('month-end remainders never go negative (O3 has this flaw; spec rule)', () => {
  test('born 29 Feb 2024, seen 28 Feb 2025: 12 mths, not "12 mths, -1 day"', () => {
    expect(age('2024-02-29', '2025-02-28')).toBe('12 mths');
  });
  test('born 31 Jan 2025, seen 28 Feb 2026: 13 mths', () => {
    expect(age('2025-01-31', '2026-02-28')).toBe('13 mths');
  });
  test('born 29 Feb 2020, seen 28 Feb 2023: 3 yrs, not "3 yrs, -1 mth"', () => {
    expect(age('2020-02-29', '2023-02-28')).toBe('3 yrs');
  });
  test('no age in any band has a negative part', () => {
    for (const birth of ['2024-01-29', '2024-01-30', '2024-01-31', '2024-02-29', '2023-03-31']) {
      for (let offset = 0; offset < 365 * 19; offset++) {
        const on = new Date(Date.UTC(2024, 0, 1) + offset * 86_400_000).toISOString().slice(0, 10);
        if (on < birth) continue;
        expect(age(birth, on), `${birth} → ${on}`).not.toMatch(/-/);
      }
    }
  });
});

describe('missing and impossible dates', () => {
  test('no date of birth', () => {
    expect(age(null, '2026-12-02')).toBe('Age unknown');
  });
  test('future date of birth is never a negative age', () => {
    expect(age('2026-12-03', '2026-12-02')).toBe('Invalid date of birth');
  });
});

describe('patientAge', () => {
  const today = d('2026-12-02');
  test('a living patient is aged to today', () => {
    expect(
      formatAge(patientAge({ birthDate: d('1987-03-14'), dead: false, deathDate: null }, today)),
    ).toBe('39 yrs');
  });
  test('a deceased patient is aged to the date of death', () => {
    expect(
      formatAge(
        patientAge({ birthDate: d('1940-01-01'), dead: true, deathDate: d('2020-06-01') }, today),
      ),
    ).toBe('80 yrs');
  });
  test('a deceased patient with no date of death has an unknown age', () => {
    expect(
      formatAge(patientAge({ birthDate: d('1940-01-01'), dead: true, deathDate: null }, today)),
    ).toBe('Age unknown');
  });
});

describe('agrees with the date arithmetic O3 uses (dayjs), over many dates', () => {
  // The same branches as O3's ageAsDuration, written against dayjs, for whole days only.
  const reference = (birth: string, on: string): string => {
    const from = dayjs(birth);
    const to = dayjs(on);
    const days = to.diff(from, 'days');
    const weeks = to.diff(from, 'weeks');
    const months = to.diff(from, 'months');
    const years = to.diff(from, 'years');
    const unit = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;
    const join = (...parts: [number, string, string][]) => {
      const nonZero = parts.filter(([n]) => n !== 0);
      return (nonZero.length > 0 ? nonZero : parts.slice(0, 1))
        .map(([n, one, many]) => unit(n, one, many))
        .join(', ');
    };
    if (weeks < 4) return join([days, 'day', 'days']);
    if (years < 1)
      return join(
        [weeks, 'wk', 'wks'],
        [to.subtract(weeks, 'weeks').diff(from, 'days'), 'day', 'days'],
      );
    if (years < 2)
      return join(
        [months, 'mth', 'mths'],
        [to.subtract(months, 'months').diff(from, 'days'), 'day', 'days'],
      );
    if (years < 18)
      return join(
        [years, 'yr', 'yrs'],
        [to.subtract(years, 'year').diff(from, 'months'), 'mth', 'mths'],
      );
    return join([years, 'yr', 'yrs']);
  };

  test('every 3rd birth date in 2020-2024, against ages from 0 days to 20 years', () => {
    const offsets = [0, 1, 2, 6, 7, 27, 28, 29, 30, 31, 58, 59, 60, 61, 364, 365, 366, 400, 729];
    offsets.push(730, 731, 1000, 1460, 1461, 2000, 6574, 6575, 6576, 7300);
    let compared = 0;
    for (let b = dayjs('2020-01-01'); b.isBefore('2025-01-01'); b = b.add(3, 'day')) {
      for (const offset of offsets) {
        const birth = b.format('YYYY-MM-DD');
        const on = b.add(offset, 'day').format('YYYY-MM-DD');
        expect(age(birth, on), `${birth} → ${on}`).toBe(reference(birth, on));
        compared++;
      }
    }
    expect(compared).toBeGreaterThan(15_000);
  });
});
