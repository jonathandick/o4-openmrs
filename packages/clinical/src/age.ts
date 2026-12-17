import { compareDates, type CalendarDate, daysBetween, daysInMonth } from './calendar-date.js';

/**
 * Age display, following O3 (`age()` in openmrs-esm-core, from NHS Digital patient banner
 * guidance, tables 7 and 8) so that O4 and O3 show the same age for the same patient.
 * See specs/find-and-open-patient.md, "Age rules".
 *
 * One deliberate difference: under 2 days O3 shows hours or minutes counted from midnight,
 * because OpenMRS has no time of birth with the date. O4 shows days.
 */

export type AgeUnit = 'year' | 'month' | 'week' | 'day';

export interface AgePart {
  readonly unit: AgeUnit;
  readonly value: number;
}

export type Age =
  { kind: 'duration'; parts: readonly AgePart[] } | { kind: 'unknown' } | { kind: 'invalid' };

/** `date` moved by `months` whole months; a day the month lacks becomes its last day (as dayjs/O3). */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const index = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month, day: Math.min(date.day, daysInMonth(year, month)) };
}

/** Whole calendar months completed from `from` to `to`. Assumes to >= from. */
export function completedMonths(from: CalendarDate, to: CalendarDate): number {
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  if (compareDates(addMonths(from, months), to) > 0) months--;
  return months;
}

/** Age on a given date: `on` is today in the user's time zone, or the date of death. */
export function ageOn(birth: CalendarDate | null, on: CalendarDate): Age {
  if (!birth) return { kind: 'unknown' };
  if (compareDates(birth, on) > 0) return { kind: 'invalid' };

  const days = daysBetween(birth, on);
  const weeks = Math.floor(days / 7);
  const months = completedMonths(birth, on);
  const years = Math.floor(months / 12);

  const parts: AgePart[] = [];
  if (weeks < 4) {
    parts.push({ unit: 'day', value: days });
  } else if (years < 1) {
    parts.push({ unit: 'week', value: weeks }, { unit: 'day', value: days - weeks * 7 });
  } else if (years < 2) {
    // Stepping back can land before the birth date for month-end birthdays (born 29 Feb,
    // seen on 28 Feb): the anniversary was the last day of a short month. Count that as 0.
    const remainder = Math.max(0, daysBetween(birth, addMonths(on, -months)));
    parts.push({ unit: 'month', value: months }, { unit: 'day', value: remainder });
  } else if (years < 18) {
    const back = addMonths(on, -12 * years);
    const remainder = compareDates(back, birth) < 0 ? 0 : completedMonths(birth, back);
    parts.push({ unit: 'year', value: years }, { unit: 'month', value: remainder });
  } else {
    parts.push({ unit: 'year', value: years });
  }
  return { kind: 'duration', parts };
}

const LABELS: Record<AgeUnit, [singular: string, plural: string]> = {
  year: ['yr', 'yrs'],
  month: ['mth', 'mths'],
  week: ['wk', 'wks'],
  day: ['day', 'days'],
};

/** "4 yrs, 1 mth", "4 wks", "0 days". Units with zero are left out, as in O3. */
export function formatAge(age: Age): string {
  switch (age.kind) {
    case 'unknown':
      return 'Age unknown';
    case 'invalid':
      return 'Invalid date of birth';
    case 'duration': {
      const nonZero = age.parts.filter((part) => part.value !== 0);
      const shown = nonZero.length > 0 ? nonZero : age.parts.slice(0, 1);
      return shown
        .map(({ unit, value }) => `${String(value)} ${LABELS[unit][value === 1 ? 0 : 1]}`)
        .join(', ');
    }
  }
}

/**
 * A patient's age as shown on screen. For a deceased patient it is the age at death;
 * if the date of death is not recorded, the age cannot be known.
 */
export function patientAge(
  patient: { birthDate: CalendarDate | null; dead: boolean; deathDate: CalendarDate | null },
  today: CalendarDate,
): Age {
  if (patient.dead) {
    return patient.deathDate ? ageOn(patient.birthDate, patient.deathDate) : { kind: 'unknown' };
  }
  return ageOn(patient.birthDate, today);
}
