// The pair's manifest, as specs/prefilled-test-backend.md defines it ("The manifest's shape",
// Clarifications of 3 Dec 2026), and the counts the checks compare with it. Text in, values
// out: no Docker and no files. Unit tests are in manifest.unit.ts.

export const countNames = ['patients', 'users', 'concepts', 'locations', 'visits'] as const;
export type CountName = (typeof countNames)[number];
export type Counts = Record<CountName, number>;

export interface BackendManifest {
  /** The date the pair was built, YYYY-MM-DD. */
  builtOn: string;
  /** The plain images the pair was built from, each as `name@sha256:...`. */
  builtFrom: { backend: string; database: string };
  /** The pair's two images, written exactly as the compose file names them. */
  pair: { backend: string; database: string };
  counts: Counts;
  /** One demo patient: "Given Family" and that patient's OpenMRS ID. */
  samplePatient: { name: string; identifier: string };
}

export type ManifestResult =
  { ok: true; manifest: BackendManifest } | { ok: false; problems: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Read a manifest and say everything that is wrong with its shape. Keys the spec does not
 * list are allowed. Whether the image names carry digests is scenario 7's business (pins.ts):
 * a pair that is not published yet has no digest, and scenarios 1 to 5 must still run on it.
 */
export function parseManifest(text: string): ManifestResult {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch (error) {
    return { ok: false, problems: [`it is not valid JSON (${String(error)})`] };
  }
  if (!isRecord(value)) return { ok: false, problems: ['it is not a JSON object'] };

  const problems: string[] = [];
  const textOf = (owner: Record<string, unknown>, key: string, label: string): string => {
    const found = owner[key];
    if (typeof found !== 'string' || found.trim() === '') {
      problems.push(`"${label}" must be a non-empty text value`);
      return '';
    }
    return found;
  };
  const section = (key: string): Record<string, unknown> => {
    const found = value[key];
    if (!isRecord(found)) {
      problems.push(`"${key}" must be an object`);
      return {};
    }
    return found;
  };

  const builtOn = textOf(value, 'builtOn', 'builtOn');
  if (builtOn !== '' && !isRealDate(builtOn)) {
    problems.push(`"builtOn" must be a date written YYYY-MM-DD, found "${builtOn}"`);
  }

  const builtFromSection = section('builtFrom');
  const builtFrom = {
    backend: textOf(builtFromSection, 'backend', 'builtFrom.backend'),
    database: textOf(builtFromSection, 'database', 'builtFrom.database'),
  };

  const pairSection = section('pair');
  const pair = {
    backend: textOf(pairSection, 'backend', 'pair.backend'),
    database: textOf(pairSection, 'database', 'pair.database'),
  };

  const countsSection = section('counts');
  const counts: Counts = { patients: 0, users: 0, concepts: 0, locations: 0, visits: 0 };
  for (const name of countNames) {
    const found = countsSection[name];
    if (typeof found !== 'number' || !Number.isSafeInteger(found) || found < 0) {
      problems.push(`"counts.${name}" must be a whole number, zero or more`);
    } else {
      counts[name] = found;
    }
  }

  const sampleSection = section('samplePatient');
  const samplePatient = {
    name: textOf(sampleSection, 'name', 'samplePatient.name'),
    identifier: textOf(sampleSection, 'identifier', 'samplePatient.identifier'),
  };
  // "name is the given name, a space, and the family name."
  if (samplePatient.name !== '' && !/^\S+( \S+)+$/.test(samplePatient.name)) {
    problems.push(
      `"samplePatient.name" must be the given name, a space, and the family name, found "${samplePatient.name}"`,
    );
  }
  if (samplePatient.identifier !== '' && /\s/.test(samplePatient.identifier)) {
    problems.push(`"samplePatient.identifier" must not contain spaces`);
  }

  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, manifest: { builtOn, builtFrom, pair, counts, samplePatient } };
}

// ---------------------------------------------------------------------------------------
// Counts, taken directly from the database ("How the counts are taken")

/** Table and the column that marks a row as removed, for each count. */
const countSources: Record<CountName, { table: string; removedColumn: 'voided' | 'retired' }> = {
  patients: { table: 'patient', removedColumn: 'voided' },
  users: { table: 'users', removedColumn: 'retired' },
  concepts: { table: 'concept', removedColumn: 'retired' },
  locations: { table: 'location', removedColumn: 'retired' },
  visits: { table: 'visit', removedColumn: 'voided' },
};

/** One query that returns a line per count: the count's name, a tab, the number. */
export const countsSql = countNames
  .map((name) => {
    const { table, removedColumn } = countSources[name];
    return `SELECT '${name}', COUNT(*) FROM ${table} WHERE ${removedColumn} = 0`;
  })
  .join(' UNION ALL ');

/** Read the `mariadb --batch --skip-column-names` output of `countsSql`. */
export function parseCountsOutput(output: string): Counts {
  const seen = new Map<string, number>();
  for (const line of output.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const match = /^([a-z]+)\t(\d+)$/.exec(line.trim());
    const name = match?.[1];
    if (name === undefined || !(countNames as readonly string[]).includes(name)) {
      throw new Error(`Unexpected line in the database's answer to the counts query: "${line}"`);
    }
    if (seen.has(name)) throw new Error(`The database answered twice for "${name}"`);
    seen.set(name, Number(match?.[2]));
  }
  const counts: Partial<Counts> = {};
  for (const name of countNames) {
    const found = seen.get(name);
    if (found === undefined) {
      throw new Error(`The database gave no count for "${name}". Its answer was: "${output}"`);
    }
    counts[name] = found;
  }
  return counts as Counts;
}

/** Every count that differs, in plain words. Empty when the two agree. */
export function countDifferences(
  expected: Counts,
  actual: Counts,
  expectedLabel = 'the manifest says',
  actualLabel = 'the database has',
): string[] {
  return countNames
    .filter((name) => expected[name] !== actual[name])
    .map(
      (name) =>
        `${name}: ${expectedLabel} ${String(expected[name])}, ${actualLabel} ${String(actual[name])}`,
    );
}

export function formatCounts(counts: Counts): string {
  return countNames.map((name) => `${name} ${String(counts[name])}`).join(', ');
}
