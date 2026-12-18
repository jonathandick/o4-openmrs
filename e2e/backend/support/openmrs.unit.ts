// Unit tests for the one part of openmrs.ts that needs no backend: turning what the two
// sample patient searches returned into a pass or a list of problems. Made-up values.
import { describe, expect, test } from 'vitest';
import { samplePatientProblems, type SearchOutcome } from './openmrs.js';

const sample = { name: 'Given Family', identifier: '100008E' };
const found = (uuid: string): SearchOutcome => ({ uuid, name: 'Given Family', returned: 1 });
const notFound = (returned: number): SearchOutcome => ({ uuid: null, name: null, returned });

describe('samplePatientProblems', { tags: ['quick'] }, () => {
  test('no problem when both searches return the patient', () => {
    expect(samplePatientProblems(sample, { byName: found('a'), byIdentifier: found('a') })).toEqual(
      [],
    );
  });

  test('a problem when the search by name does not return the patient', () => {
    const problems = samplePatientProblems(sample, {
      byName: notFound(3),
      byIdentifier: found('a'),
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('"Given Family"');
    expect(problems[0]).toContain('returned 3 patients');
    expect(problems[0]).toContain('100008E');
  });

  test('a problem when the search by identifier does not return the patient', () => {
    const problems = samplePatientProblems(sample, {
      byName: found('a'),
      byIdentifier: notFound(0),
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('"100008E"');
  });

  test('two problems when neither search returns the patient', () => {
    expect(
      samplePatientProblems(sample, { byName: notFound(0), byIdentifier: notFound(0) }),
    ).toHaveLength(2);
  });

  test('a problem when the two searches return different patients', () => {
    expect(
      samplePatientProblems(sample, { byName: found('a'), byIdentifier: found('b') }),
    ).toHaveLength(1);
  });
});
