// Unit tests for reading the o4-version answer and the status output. Made-up answers in
// several forms, because the spec does not fix one.
import { describe, expect, test } from 'vitest';
import { changeStatements, givesCommit, statements, uncommittedProblem } from './version.js';

const head = '46c2e81a06220cc09f7b26f9b3dbbebe17958194';

describe('givesCommit', { tags: ['quick'] }, () => {
  test('the full id or a short one of 7 or more', () => {
    expect(givesCommit(`commit: ${head}`, head)).toBe(true);
    expect(givesCommit('built from main at 46c2e81', head)).toBe(true);
    expect(givesCommit('{"commit":"46C2E81A06"}', head)).toBe(true);
  });
  test('not another commit, a shorter piece, or a piece from the middle', () => {
    expect(givesCommit('commit: 85e7fb0', head)).toBe(false);
    expect(givesCommit('commit: 46c2e8', head)).toBe(false);
    expect(givesCommit('commit: a06220cc09f7', head)).toBe(false);
    expect(givesCommit('', head)).toBe(false);
  });
});

describe('statements', { tags: ['quick'] }, () => {
  test('a JSON answer becomes its entries, nested ones too', () => {
    expect(statements('{"commit":"abc","git":{"dirty":true}}')).toEqual([
      'commit=abc',
      'git.dirty=true',
    ]);
  });
  test('a text answer becomes its lines', () => {
    expect(statements('branch: main\n\n  commit: abc \n')).toEqual(['branch: main', 'commit: abc']);
  });
});

describe('uncommittedProblem (scenario 4)', { tags: ['quick'] }, () => {
  const pairs: [string, string, string][] = [
    [
      'JSON with a true/false entry',
      `{"branch":"main","commit":"${head}","built":"2026-12-04T10:00:00Z","dirty":false}`,
      `{"branch":"main","commit":"${head}","built":"2026-12-04T10:09:31Z","dirty":true}`,
    ],
    [
      'text with yes and no',
      'commit: 46c2e81\nbuilt: 10:00\nuncommitted changes: no',
      'commit: 46c2e81\nbuilt: 10:09\nuncommitted changes: yes',
    ],
    [
      'a line that is only there when there are changes',
      'Built from main (46c2e81) at 10:00.',
      'Built from main (46c2e81) at 10:09.\nBuilt with uncommitted changes.',
    ],
    [
      'status in sentences',
      'O4 was built from main at 46c2e81. Your copy has not changed since.',
      'O4 was built from main at 46c2e81, with uncommitted changes.\nYour copy has not changed since.',
    ],
  ];
  test.each(pairs)('passes: %s', (_name, clean, changed) => {
    expect(uncommittedProblem(clean, changed)).toBeNull();
  });

  test('fails when nothing is said about changes', () => {
    const answer = `{"branch":"main","commit":"${head}","built":"2026-12-04T10:00:00Z"}`;
    expect(uncommittedProblem(answer, answer)).toContain('says nothing');
  });

  test('fails when the same is said with and without a change, whatever the time and commit', () => {
    const clean = '{"commit":"46c2e81","built":"2026-12-04T10:00:00Z","dirty":false}';
    const changed = '{"commit":"46c2e81","built":"2026-12-04T10:09:31Z","dirty":false}';
    expect(uncommittedProblem(clean, changed)).toContain('says the same');
    expect(
      uncommittedProblem(
        'uncommitted changes: unknown (10:00)',
        'uncommitted changes: unknown (10:09)',
      ),
    ).toContain('says the same');
  });

  test('times, numbers and commit ids are blanked before comparing', () => {
    expect(changeStatements('changes: 3 files at 46c2e81a06')).toEqual(['changes: # files at #']);
  });
});
