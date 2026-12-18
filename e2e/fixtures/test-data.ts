// The fixed synthetic test patients from specs/find-and-open-patient.md, as the scenarios
// see them. Created once per run by global-setup.ts and handed to the test workers through
// an environment variable.

export type PatientKey = 'ama' | 'kofi' | 'afua' | 'yaw' | 'esi' | 'voided';

export interface TestIdentifier {
  /** Identifier type name as OpenMRS reports it, e.g. "OpenMRS ID". */
  typeName: string;
  identifier: string;
}

export interface TestPatient {
  uuid: string;
  givenName: string;
  familyName: string;
  fullName: string;
  /** How the spec says sex is shown. */
  sex: 'Female' | 'Male';
  /** Calendar date of birth, YYYY-MM-DD. */
  birthdate: string;
  birthdateEstimated: boolean;
  /** Calendar date of death, YYYY-MM-DD, or null if not dead. */
  deathDate: string | null;
  /** Active identifiers, the preferred (OpenMRS ID) first. */
  identifiers: TestIdentifier[];
}

export interface FixtureData {
  /** The date (YYYY-MM-DD, runner's time zone) the patients were created, "today" for the spec. */
  createdOn: string;
  /** Display name of the logged-in admin's person record (REST session user.person.display). */
  adminDisplayName: string;
  patients: Record<PatientKey, TestPatient>;
}

export const fixtureEnvVar = 'O4_E2E_FIXTURES';

export function fixtureData(): FixtureData {
  const raw = process.env[fixtureEnvVar];
  if (raw === undefined || raw === '') {
    throw new Error(
      `${fixtureEnvVar} is not set. The test patients are created by e2e/fixtures/global-setup.ts; run the scenarios with "playwright test".`,
    );
  }
  return JSON.parse(raw) as FixtureData;
}

export function openmrsId(patient: TestPatient): string {
  const id = patient.identifiers.find((i) => i.typeName === 'OpenMRS ID');
  if (id === undefined) throw new Error(`${patient.fullName} has no OpenMRS ID`);
  return id.identifier;
}
