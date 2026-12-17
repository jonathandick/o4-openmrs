import { type CalendarDate, parseOpenmrsDate } from '@o4/clinical';
import { NotFoundError, rest } from './http.js';

export type Sex = 'Female' | 'Male' | 'Other' | 'Unknown';

export interface Identifier {
  type: string;
  value: string;
  preferred: boolean;
}

export interface Patient {
  uuid: string;
  givenName: string;
  middleName: string;
  familyName: string;
  fullName: string;
  sex: Sex;
  birthDate: CalendarDate | null;
  birthDateEstimated: boolean;
  dead: boolean;
  deathDate: CalendarDate | null;
  /** Active identifiers, preferred first. */
  identifiers: Identifier[];
}

export interface SearchResult {
  patients: Patient[];
  /** True when OpenMRS has more matches than were returned. */
  more: boolean;
}

export const SEARCH_LIMIT = 50;

// One representation for search and summary: everything the screens need, nothing else.
const REPRESENTATION =
  'custom:(uuid,voided,' +
  'identifiers:(identifier,preferred,voided,identifierType:(display)),' +
  'person:(gender,birthdate,birthdateEstimated,dead,deathDate,' +
  'preferredName:(givenName,middleName,familyName)))';

interface RestPatient {
  uuid: string;
  voided?: boolean;
  identifiers?: {
    identifier: string;
    preferred: boolean;
    voided?: boolean;
    identifierType?: { display?: string } | null;
  }[];
  person: {
    gender?: string | null;
    birthdate?: string | null;
    birthdateEstimated?: boolean | null;
    dead?: boolean | null;
    deathDate?: string | null;
    preferredName?: {
      givenName?: string | null;
      middleName?: string | null;
      familyName?: string | null;
    } | null;
  };
}

const SEXES: Record<string, Sex> = { F: 'Female', M: 'Male', O: 'Other' };

function toPatient(raw: RestPatient): Patient {
  const name = raw.person.preferredName;
  const givenName = name?.givenName ?? '';
  const middleName = name?.middleName ?? '';
  const familyName = name?.familyName ?? '';
  const identifiers = (raw.identifiers ?? [])
    .filter((id) => !id.voided)
    .map((id) => ({
      type: id.identifierType?.display ?? 'Identifier',
      value: id.identifier,
      preferred: id.preferred,
    }))
    .sort((a, b) => Number(b.preferred) - Number(a.preferred));
  return {
    uuid: raw.uuid,
    givenName,
    middleName,
    familyName,
    fullName: [givenName, middleName, familyName].filter(Boolean).join(' '),
    sex: SEXES[raw.person.gender ?? ''] ?? 'Unknown',
    birthDate: parseOpenmrsDate(raw.person.birthdate),
    birthDateEstimated: raw.person.birthdateEstimated === true,
    dead: raw.person.dead === true,
    deathDate: parseOpenmrsDate(raw.person.deathDate),
    identifiers,
  };
}

/**
 * Patients matching a name or identifier, as OpenMRS ranks them. Deceased patients included
 * (OpenMRS leaves them out unless asked); voided patients excluded.
 */
export async function searchPatients(query: string): Promise<SearchResult> {
  const response = await rest<{ results: RestPatient[]; links?: { rel: string }[] }>('/patient', {
    params: { q: query, includeDead: 'true', v: REPRESENTATION, limit: String(SEARCH_LIMIT) },
  });
  return {
    patients: response.results.filter((p) => !p.voided).map(toPatient),
    more: (response.links ?? []).some((link) => link.rel === 'next'),
  };
}

/** One patient. Throws NotFoundError for an unknown or voided patient. */
export async function getPatient(uuid: string): Promise<Patient> {
  const raw = await rest<RestPatient>(`/patient/${encodeURIComponent(uuid)}`, {
    params: { v: REPRESENTATION },
  });
  if (raw.voided) throw new NotFoundError();
  return toPatient(raw);
}
