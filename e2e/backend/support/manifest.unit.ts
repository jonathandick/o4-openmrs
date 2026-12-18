// Unit tests for manifest.ts. Run with the fast checks. All values are made up.
import { describe, expect, test } from 'vitest';
import {
  countDifferences,
  countsSql,
  formatCounts,
  parseCountsOutput,
  parseManifest,
  type Counts,
} from './manifest.js';

const digest = (letter: string): string => `sha256:${letter.repeat(64)}`;

const good = {
  builtOn: '2026-12-03',
  builtFrom: {
    backend: `openmrs/openmrs-reference-application-3-backend@${digest('a')}`,
    database: `mariadb@${digest('b')}`,
  },
  pair: {
    backend: `ghcr.io/example/o4-test-backend@${digest('1')}`,
    database: `ghcr.io/example/o4-test-db@${digest('2')}`,
  },
  counts: { patients: 50, users: 12, concepts: 4000, locations: 9, visits: 300 },
  samplePatient: { name: 'Given Family', identifier: '100008E' },
};

function problemsOf(value: unknown): string[] {
  const result = parseManifest(JSON.stringify(value));
  return result.ok ? [] : result.problems;
}

describe('parseManifest', { tags: ['quick'] }, () => {
  test('reads a manifest of the shape the spec gives', () => {
    const result = parseManifest(JSON.stringify(good));
    expect(result).toEqual({ ok: true, manifest: good });
  });

  test('reads the example in the spec itself, placeholders and all', () => {
    const fromSpec = `{
      "builtOn": "2026-12-03",
      "builtFrom": {
        "backend": "openmrs/openmrs-reference-application-3-backend@sha256:...",
        "database": "mariadb@sha256:..."
      },
      "pair": {
        "backend": "the backend image, written exactly as the compose file names it",
        "database": "the database image, written exactly as the compose file names it"
      },
      "counts": { "patients": 0, "users": 0, "concepts": 0, "locations": 0, "visits": 0 },
      "samplePatient": { "name": "Given Family", "identifier": "100008E" }
    }`;
    expect(parseManifest(fromSpec).ok).toBe(true);
  });

  test('a pair that is not published yet (no digest) still reads', () => {
    const local = { ...good, pair: { backend: 'o4-backend:local', database: 'o4-db:local' } };
    expect(parseManifest(JSON.stringify(local)).ok).toBe(true);
  });

  test('keys the spec does not list are allowed', () => {
    expect(parseManifest(JSON.stringify({ ...good, note: 'extra' })).ok).toBe(true);
  });

  test.each([
    ['text that is not JSON', '{ not json'],
    ['a list', '[]'],
    ['a number', '3'],
    ['null', 'null'],
  ])('%s is refused', (_what, text) => {
    expect(parseManifest(text).ok).toBe(false);
  });

  test('an empty object lists every missing part', () => {
    const problems = problemsOf({});
    expect(problems).toContain('"builtOn" must be a non-empty text value');
    expect(problems).toContain('"builtFrom" must be an object');
    expect(problems).toContain('"pair" must be an object');
    expect(problems).toContain('"counts" must be an object');
    expect(problems).toContain('"samplePatient" must be an object');
  });

  test.each([
    [
      'a missing count',
      { ...good, counts: { ...good.counts, visits: undefined } },
      'counts.visits',
    ],
    ['a count as text', { ...good, counts: { ...good.counts, users: '12' } }, 'counts.users'],
    ['a negative count', { ...good, counts: { ...good.counts, patients: -1 } }, 'counts.patients'],
    ['a count with a fraction', { ...good, counts: { ...good.counts, concepts: 1.5 } }, 'concepts'],
    ['an empty pair image', { ...good, pair: { ...good.pair, database: ' ' } }, 'pair.database'],
    [
      'a missing built-from image',
      { ...good, builtFrom: { backend: good.builtFrom.backend } },
      'builtFrom.database',
    ],
    ['a date in another style', { ...good, builtOn: '3 Dec 2026' }, 'builtOn'],
    ['a date that does not exist', { ...good, builtOn: '2026-02-30' }, 'builtOn'],
    [
      'a sample patient with one name only',
      { ...good, samplePatient: { name: 'Given', identifier: '100008E' } },
      'samplePatient.name',
    ],
    [
      'a sample patient with no identifier',
      { ...good, samplePatient: { name: 'Given Family' } },
      'samplePatient.identifier',
    ],
    [
      'a sample identifier with a space in it',
      { ...good, samplePatient: { name: 'Given Family', identifier: '100 008E' } },
      'samplePatient.identifier',
    ],
  ])('%s is refused, and the message says where', (_what, value, where) => {
    const problems = problemsOf(value);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(where);
  });
});

describe('counts', { tags: ['quick'] }, () => {
  const counts: Counts = { patients: 50, users: 12, concepts: 4000, locations: 9, visits: 300 };
  const output = 'patients\t50\nusers\t12\nconcepts\t4000\nlocations\t9\nvisits\t300\n';

  test('the query counts what the spec says, the way the spec says', () => {
    expect(countsSql).toBe(
      "SELECT 'patients', COUNT(*) FROM patient WHERE voided = 0 UNION ALL " +
        "SELECT 'users', COUNT(*) FROM users WHERE retired = 0 UNION ALL " +
        "SELECT 'concepts', COUNT(*) FROM concept WHERE retired = 0 UNION ALL " +
        "SELECT 'locations', COUNT(*) FROM location WHERE retired = 0 UNION ALL " +
        "SELECT 'visits', COUNT(*) FROM visit WHERE voided = 0",
    );
  });

  test("reads the database's answer", () => {
    expect(parseCountsOutput(output)).toEqual(counts);
    expect(parseCountsOutput(output.replaceAll('\n', '\r\n'))).toEqual(counts);
  });

  test.each([
    ['an empty answer', ''],
    ['an answer with a count missing', 'patients\t50\nusers\t12\nconcepts\t4000\nlocations\t9\n'],
    ['an answer with a count twice', `${output}visits\t300\n`],
    ['an answer with something else in it', `${output}ERROR 1045 (28000): Access denied\n`],
    ['a count that is not a number', output.replace('300', 'NULL')],
    ['a negative count', output.replace('300', '-1')],
  ])('%s is an error, not a zero', (_what, text) => {
    expect(() => parseCountsOutput(text)).toThrow();
  });

  test('equal counts give no differences', () => {
    expect(countDifferences(counts, { ...counts })).toEqual([]);
  });

  test('one extra patient is one difference, and it says which count and both numbers', () => {
    expect(countDifferences(counts, { ...counts, patients: 51 })).toEqual([
      'patients: the manifest says 50, the database has 51',
    ]);
  });

  test('every count that differs is listed', () => {
    const other: Counts = { patients: 0, users: 13, concepts: 4000, locations: 8, visits: 301 };
    expect(countDifferences(counts, other, 'before', 'after')).toEqual([
      'patients: before 50, after 0',
      'users: before 12, after 13',
      'locations: before 9, after 8',
      'visits: before 300, after 301',
    ]);
  });

  test('formatCounts gives all five in the order of the spec', () => {
    expect(formatCounts(counts)).toBe(
      'patients 50, users 12, concepts 4000, locations 9, visits 300',
    );
  });
});
