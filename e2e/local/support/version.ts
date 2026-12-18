// Scenario 4: reading what the o4-version address and `scripts/local.sh status` say. The spec
// fixes what they tell (branch, commit, time of the build, uncommitted changes) but not the
// form, so nothing here depends on JSON keys or exact wording. Pure functions, unit-tested.

/** The shortest piece of a commit id that counts as "giving the commit" (git's own short form). */
export const shortestCommit = 7;

/** Does the text contain the checked-out commit, in full or shortened to at least 7 characters? */
export function givesCommit(text: string, head: string): boolean {
  const tokens = text.toLowerCase().match(/[0-9a-f]+/g) ?? [];
  return tokens.some(
    (token) => token.length >= shortestCommit && head.toLowerCase().startsWith(token),
  );
}

const changeWords = /uncommitted|not committed|dirty|modified|local change|changed|changes|clean/i;

function flatten(value: unknown, prefix: string, out: string[]): void {
  if (typeof value === 'object' && value !== null) {
    for (const [key, inner] of Object.entries(value)) {
      flatten(inner, prefix === '' ? key : `${prefix}.${key}`, out);
    }
  } else {
    out.push(`${prefix}=${String(value)}`);
  }
}

/**
 * The separate statements of an answer: the entries of a JSON answer ("key=value"), or the
 * lines of a text answer.
 */
export function statements(answer: string): string[] {
  try {
    const parsed: unknown = JSON.parse(answer);
    if (typeof parsed === 'object' && parsed !== null) {
      const out: string[] = [];
      flatten(parsed, '', out);
      return out;
    }
  } catch {
    // Not JSON: read it as lines of text.
  }
  return answer
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/** The statements that speak about uncommitted changes, with ids, times and numbers blanked. */
export function changeStatements(answer: string): string[] {
  return statements(answer)
    .filter((statement) => changeWords.test(statement))
    .map((statement) =>
      statement
        .toLowerCase()
        .replace(/\b[0-9a-f]{7,40}\b/g, '#')
        .replace(/\d+/g, '#'),
    )
    .sort();
}

/**
 * "With an uncommitted change to a file of the site, both say so." Compares what was said
 * for a build with no uncommitted change (`clean`) and for one with a change (`changed`).
 * It passes when the second speaks about changes and does not say the same as the first.
 * Returns what is wrong, or null.
 */
export function uncommittedProblem(clean: string, changed: string): string | null {
  const after = changeStatements(changed);
  if (after.length === 0) {
    return (
      'It says nothing about uncommitted changes. The check looks for a line (or a JSON entry) ' +
      'with one of: uncommitted, not committed, dirty, modified, local change, changed, changes, clean.'
    );
  }
  const before = changeStatements(clean);
  if (JSON.stringify(before) === JSON.stringify(after)) {
    return (
      'It says the same about uncommitted changes with and without one:\n  ' + after.join('\n  ')
    );
  }
  return null;
}
