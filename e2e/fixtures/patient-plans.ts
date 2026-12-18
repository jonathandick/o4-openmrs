// The fixed synthetic test patients from specs/find-and-open-patient.md, as plans that
// global-setup.ts creates in OpenMRS. Pure: no backend calls, so it can be unit checked.
//
// Synthetic data only. Never put real-looking patient data here.
import { addDays, addMonths, expectedAge, type CalendarDate } from './expected-age.js';
import type { PatientKey } from './test-data.js';

export interface PatientPlan {
  key: PatientKey;
  givenName: string;
  familyName: string;
  gender: 'F' | 'M';
  birthdate: CalendarDate;
  birthdateEstimated: boolean;
  deathDate: CalendarDate | null;
  secondIdentifier: boolean;
  voidAfterCreate: boolean;
}

const base = {
  birthdateEstimated: false,
  deathDate: null,
  secondIdentifier: false,
  voidAfterCreate: false,
} as const;

/** The patients for a test run on `today` (the runner's local date). */
export function patientPlans(today: CalendarDate): PatientPlan[] {
  return [
    {
      ...base,
      key: 'ama',
      givenName: 'Ama',
      familyName: 'Testpatient',
      gender: 'F',
      birthdate: { year: 1987, month: 3, day: 14 },
      secondIdentifier: true,
    },
    {
      ...base,
      key: 'kofi',
      givenName: 'Kofi',
      familyName: 'Babytest',
      gender: 'M',
      birthdate: addDays(today, -20),
    },
    {
      ...base,
      key: 'afua',
      givenName: 'Afua',
      familyName: 'Infanttest',
      gender: 'F',
      birthdate: addDays(today, -(10 * 7 + 3)),
    },
    {
      ...base,
      key: 'yaw',
      givenName: 'Yaw',
      familyName: 'Toddlertest',
      gender: 'M',
      birthdate: addMonths(today, -14),
      birthdateEstimated: true,
    },
    {
      ...base,
      key: 'esi',
      givenName: 'Esi',
      familyName: 'Deceasedtest',
      gender: 'F',
      birthdate: { year: 1940, month: 1, day: 1 },
      deathDate: { year: 2020, month: 6, day: 1 },
    },
    {
      // Scenario 13: a test patient that has been voided.
      ...base,
      key: 'voided',
      givenName: 'Abena',
      familyName: 'Voidedtest',
      gender: 'F',
      birthdate: { year: 2001, month: 5, day: 5 },
      voidAfterCreate: true,
    },
  ];
}

/** The ages the spec's fixture list promises on the day the patients are created. */
export const promisedAges: Partial<Record<PatientKey, string>> = {
  kofi: '20 days',
  afua: '10 wks, 3 days',
  yaw: '14 mths',
  esi: '80 yrs',
};

/** Throws unless every planned patient's age, by the scenarios' helper, is what the spec promises on `today`. */
export function checkPlans(plans: PatientPlan[], today: CalendarDate): void {
  for (const plan of plans) {
    const promised = promisedAges[plan.key];
    const ageOn = (date: CalendarDate) => expectedAge(plan.birthdate, plan.deathDate ?? date);
    if (promised !== undefined && ageOn(today) !== promised) {
      throw new Error(`${plan.givenName} would be ${ageOn(today)}, not ${promised}`);
    }
  }
}
