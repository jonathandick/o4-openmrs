// Playwright global setup: create the fixed synthetic test patients from
// specs/find-and-open-patient.md through the OpenMRS REST API, once per run.
//
// Each run first voids any patients left over from earlier runs with the same family names,
// so reruns start clean and "born 20 days ago" is relative to today. Identifier types, the
// OpenMRS ID generator (idgen module) and a location are looked up at run time.
//
// Synthetic data only. Never put real-looking patient data here.
import { formatDate, type CalendarDate } from './expected-age.js';
import { checkPlans, patientPlans, type PatientPlan } from './patient-plans.js';
import { restDelete, restGet, restPost, type Results } from './openmrs-rest.js';
import {
  fixtureEnvVar,
  type FixtureData,
  type PatientKey,
  type TestIdentifier,
  type TestPatient,
} from './test-data.js';

interface Ref {
  uuid: string;
  display: string;
}

interface IdentifierType extends Ref {
  name: string;
  required: boolean;
  validator: string | null;
  format: string | null;
  retired: boolean;
}

interface IdentifierSource extends Ref {
  identifierType: Ref;
  retired?: boolean | null;
}

interface Location extends Ref {
  tags?: Ref[];
  retired?: boolean;
}

interface FullPatient {
  uuid: string;
  voided: boolean;
  person: { names: { givenName: string; familyName: string; voided: boolean }[] };
}

const voidReason = 'O4 e2e fixture reset (synthetic test data)';

/** The test run's date, in this machine's time zone (the one the default browser projects use). */
function localToday(): CalendarDate {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

async function voidLeftovers(familyName: string): Promise<number> {
  // includeDead: the REST patient search leaves out dead patients unless asked.
  const found = await restGet<Results<FullPatient>>(
    `/patient?q=${encodeURIComponent(familyName)}&includeDead=true&v=full&limit=100`,
  );
  const leftovers = found.results.filter(
    (p) => !p.voided && p.person.names.some((n) => !n.voided && n.familyName === familyName),
  );
  for (const p of leftovers) {
    await restDelete(`/patient/${p.uuid}?reason=${encodeURIComponent(voidReason)}`);
  }
  return leftovers.length;
}

interface Lookups {
  openmrsIdType: IdentifierType;
  secondType: IdentifierType;
  openmrsIdSource: IdentifierSource;
  location: Location;
}

async function lookups(): Promise<Lookups> {
  const types = (await restGet<Results<IdentifierType>>('/patientidentifiertype?v=full')).results;
  const openmrsIdType = types.find((t) => t.name === 'OpenMRS ID' && !t.retired);
  if (openmrsIdType === undefined) throw new Error('No "OpenMRS ID" identifier type found');

  // The second identifier needs a type with no check-digit validator and no format, so a
  // made-up synthetic value is accepted. Prefer well-known names so the choice is stable.
  const free = types.filter(
    (t) =>
      t.uuid !== openmrsIdType.uuid &&
      !t.retired &&
      !t.required &&
      t.validator === null &&
      (t.format ?? '') === '',
  );
  const preference = ['ID Card', 'Legacy ID', 'Old Identification Number'];
  const secondType =
    preference.map((name) => free.find((t) => t.name === name)).find((t) => t !== undefined) ??
    free[0];
  if (secondType === undefined) throw new Error('No identifier type usable for a second ID');

  const sources = (await restGet<Results<IdentifierSource>>('/idgen/identifiersource?v=full'))
    .results;
  const openmrsIdSource = sources.find(
    (s) => s.identifierType.uuid === openmrsIdType.uuid && s.retired !== true,
  );
  if (openmrsIdSource === undefined) throw new Error('No idgen source for "OpenMRS ID"');

  const locations = (await restGet<Results<Location>>('/location?v=default&limit=100')).results;
  const location =
    locations.find((l) => l.tags?.some((t) => t.display === 'Login Location')) ?? locations[0];
  if (location === undefined) throw new Error('No location found');

  return { openmrsIdType, secondType, openmrsIdSource, location };
}

async function nextOpenmrsId(source: IdentifierSource): Promise<string> {
  const generated = await restPost<{ identifier: string }>(
    `/idgen/identifiersource/${source.uuid}/identifier`,
    {},
  );
  return generated.identifier;
}

async function createPatient(plan: PatientPlan, l: Lookups, runTag: string): Promise<TestPatient> {
  const openmrsId = await nextOpenmrsId(l.openmrsIdSource);
  const person: Record<string, unknown> = {
    names: [{ givenName: plan.givenName, familyName: plan.familyName, preferred: true }],
    gender: plan.gender,
    birthdate: formatDate(plan.birthdate),
    birthdateEstimated: plan.birthdateEstimated,
  };
  if (plan.deathDate !== null) {
    person['dead'] = true;
    person['deathDate'] = formatDate(plan.deathDate);
    // OpenMRS refuses a dead person without a cause of death, coded or not.
    person['causeOfDeathNonCoded'] = 'Synthetic test record';
  }
  const created = await restPost<{ uuid: string }>('/patient', {
    person,
    identifiers: [
      {
        identifier: openmrsId,
        identifierType: l.openmrsIdType.uuid,
        location: l.location.uuid,
        preferred: true,
      },
    ],
  });

  const identifiers: TestIdentifier[] = [{ typeName: l.openmrsIdType.name, identifier: openmrsId }];
  if (plan.secondIdentifier) {
    const second = `O4T-${runTag}`;
    await restPost(`/patient/${created.uuid}/identifier`, {
      identifier: second,
      identifierType: l.secondType.uuid,
      location: l.location.uuid,
      preferred: false,
    });
    identifiers.push({ typeName: l.secondType.name, identifier: second });
  }
  if (plan.voidAfterCreate) {
    await restDelete(`/patient/${created.uuid}?reason=${encodeURIComponent(voidReason)}`);
  }

  return {
    uuid: created.uuid,
    givenName: plan.givenName,
    familyName: plan.familyName,
    fullName: `${plan.givenName} ${plan.familyName}`,
    sex: plan.gender === 'F' ? 'Female' : 'Male',
    birthdate: formatDate(plan.birthdate),
    birthdateEstimated: plan.birthdateEstimated,
    deathDate: plan.deathDate === null ? null : formatDate(plan.deathDate),
    identifiers,
  };
}

/** Fail setup early if the backend does not find what the scenarios will search for. */
async function checkSearchable(
  ama: TestPatient,
  esi: TestPatient,
  voided: TestPatient,
): Promise<void> {
  const byName = await restGet<Results<Ref>>(`/patient?q=Testpatient`);
  if (!byName.results.some((p) => p.uuid === ama.uuid)) {
    throw new Error('Setup check: REST search for "Testpatient" does not find Ama Testpatient');
  }
  const id = ama.identifiers[0]?.identifier ?? '';
  const byId = await restGet<Results<Ref>>(`/patient?q=${encodeURIComponent(id)}`);
  if (byId.results.length !== 1 || byId.results[0]?.uuid !== ama.uuid) {
    throw new Error(`Setup check: REST search for "${id}" does not return exactly Ama`);
  }
  // O4 asks OpenMRS to include dead patients (spec section 3); the backend must then find Esi.
  const byDead = await restGet<Results<Ref>>(`/patient?q=Deceasedtest&includeDead=true`);
  if (!byDead.results.some((p) => p.uuid === esi.uuid)) {
    throw new Error('Setup check: REST search with includeDead does not find Esi Deceasedtest');
  }
  const byVoided = await restGet<Results<Ref>>(`/patient?q=Voidedtest&includeDead=true`);
  if (byVoided.results.some((p) => p.uuid === voided.uuid)) {
    throw new Error('Setup check: the voided test patient is still returned by REST search');
  }
}

export async function createTestPatients(): Promise<FixtureData> {
  const today = localToday();
  const planned = patientPlans(today);
  // The helper and the fixtures must agree on the spec's wording before any browser runs.
  checkPlans(planned, today);

  for (const p of planned) await voidLeftovers(p.familyName);

  const l = await lookups();
  const runTag = Date.now().toString(36).toUpperCase();
  const created: Partial<Record<PatientKey, TestPatient>> = {};
  for (const p of planned) created[p.key] = await createPatient(p, l, runTag);

  const { ama, kofi, afua, yaw, esi, voided } = created;
  if (!ama || !kofi || !afua || !yaw || !esi || !voided) throw new Error('setup incomplete');
  await checkSearchable(ama, esi, voided);

  const session = await restGet<{ user?: { person?: { display?: string } } }>('/session');
  const adminDisplayName = session.user?.person?.display;
  if (adminDisplayName === undefined) throw new Error('No display name for the admin user');

  return {
    createdOn: formatDate(today),
    adminDisplayName,
    patients: { ama, kofi, afua, yaw, esi, voided },
  };
}

export default async function globalSetup(): Promise<void> {
  const data = await createTestPatients();
  process.env[fixtureEnvVar] = JSON.stringify(data);
}
