// Saving and looking up synthetic patients for the scenarios, through the address of one
// of the two apps (never the backend's own port, which the spec does not name).
//
// Synthetic data only. Every patient made here has the given name "Synthetic" and a family
// name beginning "Localcheck", so anyone can see where it came from.
import { loginPassword, loginUser, o4Origin } from './env.js';

const auth = `Basic ${btoa(`${loginUser}:${loginPassword}`)}`;

export class RestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function rest(
  origin: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<unknown> {
  const url = `${origin}/openmrs/ws/rest/v1${path}`;
  const init: RequestInit = {
    method,
    headers: {
      Authorization: auth,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    signal: AbortSignal.timeout(60_000),
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    throw new Error(
      `${method} ${url} got no answer: ${error instanceof Error ? error.message : String(error)}`,
      {
        cause: error,
      },
    );
  }
  const text = await response.text();
  if (!response.ok) {
    throw new RestError(
      response.status,
      `${method} ${url} failed with HTTP ${String(response.status)}: ${text.slice(0, 300)}`,
    );
  }
  return text === '' ? undefined : (JSON.parse(text) as unknown);
}

interface Results<T> {
  results: T[];
}
interface Ref {
  uuid: string;
  display?: string | null;
}

export interface SyntheticPatient {
  uuid: string;
  openmrsId: string;
  givenName: string;
  familyName: string;
  fullName: string;
}

/** Five random letters, so two runs never share a patient name. Letters only: names are checked. */
export function randomLetters(random: () => number = Math.random): string {
  return Array.from({ length: 5 }, () => String.fromCharCode(97 + Math.floor(random() * 26))).join(
    '',
  );
}

/** "Localcheck" + what the patient is for + five letters, for example "Localcheckresetqwert". */
export function familyNameFor(purpose: string, letters: string = randomLetters()): string {
  if (!/^[a-z]+$/.test(purpose)) throw new Error('purpose must be lower-case letters');
  return `Localcheck${purpose}${letters}`;
}

/**
 * Save one new patient through the REST API at `origin`, the way e2e/fixtures/global-setup.ts
 * does: look up the "OpenMRS ID" type, its generator and a location, ask for the next ID, save.
 */
export async function saveSyntheticPatient(
  purpose: string,
  origin: string = o4Origin,
): Promise<SyntheticPatient> {
  const givenName = 'Synthetic';
  const familyName = familyNameFor(purpose);
  const types = (
    (await rest(origin, 'GET', '/patientidentifiertype?v=full')) as Results<
      Ref & { name: string; retired: boolean }
    >
  ).results;
  const idType = types.find((type) => type.name === 'OpenMRS ID' && !type.retired);
  if (idType === undefined) throw new Error('The backend has no "OpenMRS ID" identifier type.');
  const sources = (
    (await rest(origin, 'GET', '/idgen/identifiersource?v=full')) as Results<
      Ref & { identifierType: Ref; retired?: boolean | null }
    >
  ).results;
  const source = sources.find((s) => s.identifierType.uuid === idType.uuid && s.retired !== true);
  if (source === undefined) throw new Error('The backend has no generator for "OpenMRS ID".');
  const locations = (
    (await rest(origin, 'GET', '/location?v=default&limit=100')) as Results<Ref & { tags?: Ref[] }>
  ).results;
  const location =
    locations.find((l) => l.tags?.some((tag) => tag.display === 'Login Location')) ?? locations[0];
  if (location === undefined) throw new Error('The backend has no location.');
  const { identifier } = (await rest(
    origin,
    'POST',
    `/idgen/identifiersource/${source.uuid}/identifier`,
    {},
  )) as {
    identifier: string;
  };
  const created = (await rest(origin, 'POST', '/patient', {
    person: {
      names: [{ givenName, familyName, preferred: true }],
      gender: 'F',
      birthdate: '1980-01-01',
      birthdateEstimated: false,
    },
    identifiers: [
      { identifier, identifierType: idType.uuid, location: location.uuid, preferred: true },
    ],
  })) as { uuid: string };
  return {
    uuid: created.uuid,
    openmrsId: identifier,
    givenName,
    familyName,
    fullName: `${givenName} ${familyName}`,
  };
}

export type PatientState = 'there' | 'voided' | 'gone';

/** Ask for one patient by uuid. "gone" means the backend answers that there is none. */
export async function patientState(uuid: string, origin: string = o4Origin): Promise<PatientState> {
  try {
    const patient = (await rest(origin, 'GET', `/patient/${uuid}?v=default`)) as {
      voided?: boolean | null;
    };
    return patient.voided === true ? 'voided' : 'there';
  } catch (error) {
    if (error instanceof RestError && error.status === 404) return 'gone';
    throw error;
  }
}
