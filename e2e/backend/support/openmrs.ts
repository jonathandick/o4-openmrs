// What scenarios 1 to 5 of specs/prefilled-test-backend.md ask the backend through its REST
// API: is it ready, where is the manifest's sample patient, and saving a synthetic patient.
// Uses the repo's existing REST helper for test setup (e2e/fixtures/openmrs-rest.ts), and
// follows e2e/fixtures/global-setup.ts for how a patient is created.
//
// Synthetic data only. The names below are made up and are plainly not a person's name.
import {
  adminPassword,
  adminUser,
  openmrsUrl,
  RestError,
  restGet,
  restPost,
  type Results,
} from '../../fixtures/openmrs-rest.js';

const openmrsIdTypeName = 'OpenMRS ID';

interface Ref {
  uuid: string;
  display?: string | null;
}

interface FoundIdentifier {
  identifier?: string | null;
  voided?: boolean | null;
  identifierType?: Ref | null;
}

interface FoundPatient {
  uuid: string;
  voided?: boolean | null;
  identifiers?: FoundIdentifier[] | null;
  person?: { display?: string | null } | null;
}

function hasOpenmrsId(patient: FoundPatient, openmrsId: string): boolean {
  return (patient.identifiers ?? []).some(
    (id) =>
      id.voided !== true &&
      id.identifier === openmrsId &&
      id.identifierType?.display === openmrsIdTypeName,
  );
}

// ---------------------------------------------------------------------------------------
// Ready

/**
 * One request, no waiting: does the backend answer a logged-in request right now? This is
 * the same question scripts/openmrs-wait.sh asks.
 */
export async function isReadyNow(): Promise<boolean> {
  try {
    const session = await restGet<{ authenticated?: boolean }>('/session');
    return session.authenticated === true;
  } catch {
    return false;
  }
}

/** True if anything at all answers at the backend's address, ready or not. */
export async function somethingAnswers(): Promise<boolean> {
  try {
    await fetch(`${openmrsUrl}/ws/rest/v1/session`, {
      headers: { Authorization: `Basic ${btoa(`${adminUser}:${adminPassword}`)}` },
      signal: AbortSignal.timeout(5000),
    });
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------
// The sample patient

export interface SearchOutcome {
  /** The uuid of the patient the search returned with the wanted OpenMRS ID, or null. */
  uuid: string | null;
  /** That patient's name as the backend shows it, or null. */
  name: string | null;
  /** How many patients the search returned in all. */
  returned: number;
}

/**
 * The REST patient search for `query`: does it return a patient with this OpenMRS ID?
 * One request. No retries and no waiting.
 */
export async function searchForOpenmrsId(query: string, openmrsId: string): Promise<SearchOutcome> {
  const found = await restGet<Results<FoundPatient>>(
    `/patient?q=${encodeURIComponent(query)}&v=full&limit=100`,
  );
  const match = found.results.find((patient) => hasOpenmrsId(patient, openmrsId));
  return {
    uuid: match?.uuid ?? null,
    name: match?.person?.display ?? null,
    returned: found.results.length,
  };
}

export interface SampleObservation {
  byName: SearchOutcome;
  byIdentifier: SearchOutcome;
}

/** "A search for the manifest's sample patient finds that patient by name and by identifier." */
export async function findSamplePatient(sample: {
  name: string;
  identifier: string;
}): Promise<SampleObservation> {
  return {
    byName: await searchForOpenmrsId(sample.name, sample.identifier),
    byIdentifier: await searchForOpenmrsId(sample.identifier, sample.identifier),
  };
}

/** What is wrong with a sample observation, in plain words. Empty when the patient is found. */
export function samplePatientProblems(
  sample: { name: string; identifier: string },
  seen: SampleObservation,
): string[] {
  const problems: string[] = [];
  const notFound = (query: string, outcome: SearchOutcome): string =>
    `The patient search for "${query}" returned ${String(outcome.returned)} patients, ` +
    `none with the OpenMRS ID ${sample.identifier}.`;
  if (seen.byName.uuid === null) problems.push(notFound(sample.name, seen.byName));
  if (seen.byIdentifier.uuid === null) {
    problems.push(notFound(sample.identifier, seen.byIdentifier));
  }
  if (
    seen.byName.uuid !== null &&
    seen.byIdentifier.uuid !== null &&
    seen.byName.uuid !== seen.byIdentifier.uuid
  ) {
    problems.push(
      `The searches by name and by identifier returned two different patients with the OpenMRS ID ${sample.identifier}.`,
    );
  }
  return problems;
}

// ---------------------------------------------------------------------------------------
// A new synthetic patient

export interface SyntheticPatient {
  uuid: string;
  openmrsId: string;
  name: string;
}

interface IdentifierType extends Ref {
  name: string;
  retired: boolean;
}

interface IdentifierSource extends Ref {
  identifierType: Ref;
  retired?: boolean | null;
}

interface Location extends Ref {
  tags?: Ref[];
}

/**
 * Save one new patient through the REST API, as e2e/fixtures/global-setup.ts does: look up
 * the "OpenMRS ID" identifier type, its generator and a location, ask the generator for the
 * next ID, then save. The given name is always "Synthetic"; `familyName` says which check
 * made the patient (for example "Resetcheck").
 */
export async function saveSyntheticPatient(familyName: string): Promise<SyntheticPatient> {
  const givenName = 'Synthetic';
  const types = (await restGet<Results<IdentifierType>>('/patientidentifiertype?v=full')).results;
  const idType = types.find((type) => type.name === openmrsIdTypeName && !type.retired);
  if (idType === undefined) throw new Error(`No "${openmrsIdTypeName}" identifier type found`);

  const sources = (await restGet<Results<IdentifierSource>>('/idgen/identifiersource?v=full'))
    .results;
  const source = sources.find(
    (candidate) => candidate.identifierType.uuid === idType.uuid && candidate.retired !== true,
  );
  if (source === undefined) throw new Error(`No ID generator for "${openmrsIdTypeName}" found`);

  const locations = (await restGet<Results<Location>>('/location?v=default&limit=100')).results;
  const location =
    locations.find((candidate) =>
      candidate.tags?.some((tag) => tag.display === 'Login Location'),
    ) ?? locations[0];
  if (location === undefined) throw new Error('No location found');

  const { identifier: openmrsId } = await restPost<{ identifier: string }>(
    `/idgen/identifiersource/${source.uuid}/identifier`,
    {},
  );
  const created = await restPost<{ uuid: string }>('/patient', {
    person: {
      names: [{ givenName, familyName, preferred: true }],
      gender: 'F',
      birthdate: '1980-01-01',
      birthdateEstimated: false,
    },
    identifiers: [
      {
        identifier: openmrsId,
        identifierType: idType.uuid,
        location: location.uuid,
        preferred: true,
      },
    ],
  });
  return { uuid: created.uuid, openmrsId, name: `${givenName} ${familyName}` };
}

export type PatientState = 'there' | 'voided' | 'gone';

/** Ask the backend for one patient by uuid. "gone" means it answers that there is none. */
export async function patientState(uuid: string): Promise<PatientState> {
  try {
    const patient = await restGet<FoundPatient>(`/patient/${uuid}?v=full`);
    return patient.voided === true ? 'voided' : 'there';
  } catch (error) {
    if (error instanceof RestError && error.status === 404) return 'gone';
    throw error;
  }
}
