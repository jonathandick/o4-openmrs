// The scenarios' own idea of what age the app should show, written from the age rules in
// specs/find-and-open-patient.md (revised 2 Dec 2026: O3 style). Deliberately independent
// of packages/clinical: the scenarios must not share code with the thing they check.
//
// Rules (from the spec):
//   under 4 weeks             -> days              "27 days"
//   4 weeks to under 1 year   -> weeks and days    "4 wks, 1 day"; "4 wks"
//   1 year to under 2 years   -> months and days   "13 mths, 8 days"; "12 mths"
//   2 years to under 18 years -> years and months  "4 yrs, 1 mth"; "4 yrs"
//   18 years and over         -> years             "18 yrs"
//   Units day/days, wk/wks, mth/mths, yr/yrs. Zero units left out. Parts joined with ", ".
//   Whole completed calendar units. A month or year is complete on the same day of the
//   month, or on the last day of a shorter month (born 31 Jan; born 29 Feb).
//   Remainder: step back from today by the whole units, then count from the date of birth.
//   Under 2 days: days ("0 days", "1 day"), not hours.
//   A date of birth in the future -> "Invalid date of birth".
//
//   Difference from O3: if stepping back lands before the date of birth (some month-end
//   birthdays), the remainder is 0: born 29 Feb 2024, seen 28 Feb 2025 -> "12 mths"; born
//   29 Feb 2020, seen 28 Feb 2023 -> "3 yrs".

export interface CalendarDate {
  year: number;
  /** 1 to 12 */
  month: number;
  day: number;
}

export function parseDate(isoDate: string): CalendarDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (match === null) throw new Error(`Not a YYYY-MM-DD date: ${isoDate}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

export function formatDate(date: CalendarDate): string {
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`;
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function dayNumber(date: CalendarDate): number {
  return Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/** `months` calendar months later (or earlier, if negative); a missing day becomes the month's last day. */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const index = date.month - 1 + months;
  const year = date.year + Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

/** Whole months from `from` to `to`; 0 if `to` is before `from` (the spec's negative-remainder rule). */
function completedMonths(from: CalendarDate, to: CalendarDate): number {
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  while (months > 0 && compareDates(addMonths(from, months), to) > 0) months -= 1;
  return Math.max(months, 0);
}

const units = {
  years: ['yr', 'yrs'],
  months: ['mth', 'mths'],
  weeks: ['wk', 'wks'],
  days: ['day', 'days'],
} as const;

type Parts = Partial<Record<keyof typeof units, number>>;

function format(parts: Parts): string {
  const shown = (Object.keys(units) as (keyof typeof units)[])
    .map((unit) => {
      const n = parts[unit] ?? 0;
      return n === 0 ? '' : `${String(n)} ${units[unit][n === 1 ? 0 : 1]}`;
    })
    .filter((text) => text !== '');
  return shown.length === 0 ? '0 days' : shown.join(', ');
}

/** Age as the spec says it is shown, on `today` (for a dead patient, pass the date of death). */
export function expectedAge(birth: CalendarDate, today: CalendarDate): string {
  if (compareDates(birth, today) > 0) return 'Invalid date of birth';
  const days = dayNumber(today) - dayNumber(birth);
  if (days < 28) return format({ days });

  const months = completedMonths(birth, today);
  const years = Math.floor(months / 12);
  if (years < 1) {
    const weeks = Math.floor(days / 7);
    return format({ weeks, days: days - weeks * 7 });
  }
  if (years < 2) {
    const remainder = dayNumber(addMonths(today, -months)) - dayNumber(birth);
    return format({ months, days: Math.max(remainder, 0) });
  }
  if (years < 18) {
    return format({ years, months: completedMonths(birth, addMonths(today, -12 * years)) });
  }
  return format({ years });
}
