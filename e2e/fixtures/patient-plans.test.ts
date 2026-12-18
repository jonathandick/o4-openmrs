// The fixtures must give the ages the spec promises on the day they are made, on any run date.
import { describe, expect, test } from 'vitest';
import { addDays } from './expected-age.js';
import { checkPlans, patientPlans } from './patient-plans.js';

describe('fixture patient plans', { tags: ['release'] }, () => {
  test('every run date from 2026 to 2036 gives the promised ages', () => {
    let day = { year: 2026, month: 1, day: 1 };
    const failures: string[] = [];
    while (day.year < 2037) {
      try {
        checkPlans(patientPlans(day), day);
      } catch (error) {
        failures.push(`${JSON.stringify(day)}: ${String(error)}`);
      }
      day = addDays(day, 1);
    }
    expect(failures).toEqual([]);
  });
});
