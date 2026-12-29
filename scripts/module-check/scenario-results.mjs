// What became of each browser scenario of a module, read from Playwright's own reports: for the part
// "the scenarios in O3" of `npm run check:module` (scripts/module-check/scenarios-in-o3.mjs).
//
// Two reports are read. The first only lists the module's scenarios; the second is of the run. A
// scenario that is in the list and has no result in the run did not run, whatever the reason, and is
// never counted as passed. Checked through the command, by
// e2e/o4-modules/command/scenarios-in-o3.scenario.ts.

const isSentence = (value) => typeof value === 'string' && value.trim() !== '';
// eslint-disable-next-line no-control-regex
const plain = (text) => String(text ?? '').replace(/\u001b\[[0-9;]*m/g, '');
const firstLine = (text) =>
  plain(text)
    .split('\n')
    .map((line) => line.trim())
    .find((line) => line !== '') ?? 'no words were given';

/** Every scenario of one Playwright JSON report, in its order. */
export function scenariosOf(report) {
  const found = [];
  const walk = (suite, titles) => {
    for (const spec of suite.specs ?? []) {
      const [test] = spec.tests;
      found.push({
        id: spec.id,
        file: spec.file,
        title: spec.title,
        titles: [...titles, spec.title],
        name: `${[...titles, spec.title].join(' › ')} (${spec.file})`,
        test,
      });
    }
    // A file is a suite too, named by the file: its name is not a part of the title.
    for (const child of suite.suites ?? []) walk(child, [...titles, child.title]);
  };
  for (const file of report?.suites ?? []) walk(file, []);
  return found;
}

/** What the runner itself said went wrong, outside any scenario. */
export const runnerErrors = (report) =>
  (report?.errors ?? []).map((error) => firstLine(error.message));

/**
 * What the module declares it cannot run in O3 (`o4Check.inO3.scenariosNotRun`, a scenario's title
 * to one sentence), against the scenarios it has: the reason by scenario id, and what is wrong.
 */
export function declaredNotRun(declared, listed) {
  const reasons = new Map();
  const problems = [];
  if (declared === undefined) return { reasons, problems };
  const key = 'o4Check.inO3.scenariosNotRun';
  if (declared === null || typeof declared !== 'object' || Array.isArray(declared)) {
    return {
      reasons,
      problems: [`${key} is not an object of scenario titles, each with a sentence`],
    };
  }
  for (const [title, reason] of Object.entries(declared)) {
    const named = listed.filter((one) => one.title === title || one.titles.join(' › ') === title);
    if (!isSentence(reason)) {
      problems.push(`${key}["${title}"] is not a sentence that says why it cannot run in O3`);
    } else if (named.length !== 1) {
      problems.push(
        `${key} names "${title}", and the module has ${named.length === 0 ? 'no such scenario' : `${String(named.length)} scenarios of that title`}`,
      );
    } else reasons.set(named[0].id, reason);
  }
  return { reasons, problems };
}

/**
 * What became of each listed scenario: `state` is "passed", "failed" or "not run"; `why` says why
 * for the last two; `red` says whether it turns the part red. A scenario passed only when Playwright
 * ran it and it passed as a scenario that is meant to pass. One that did not run is red, unless the
 * module gives the reason: in its declaration, or in the scenario's own `test.skip(..., reason)`.
 */
export function whatBecame(listed, ran, reasons) {
  const byId = new Map(ran.map((one) => [one.id, one.test]));
  return listed.map(({ id, name }) => {
    const test = byId.get(id);
    const result = test?.results.at(-1);
    if (result === undefined) {
      const declared = reasons.get(id);
      return declared === undefined
        ? { name, state: 'not run', why: 'the run ended with no result for it', red: true }
        : { name, state: 'not run', why: declared, red: false };
    }
    if (result.status === 'skipped') {
      const said = (test.annotations ?? []).find(
        ({ type, description }) => /^(skip|fixme)$/.test(type) && isSentence(description),
      )?.description;
      return said === undefined
        ? { name, state: 'not run', why: 'it was passed over, and no reason is given', red: true }
        : { name, state: 'not run', why: said, red: false };
    }
    if (result.status === 'passed' && test.expectedStatus === 'passed') {
      return { name, state: 'passed', red: false };
    }
    const why =
      test.expectedStatus === 'failed'
        ? 'the module marks it as one that must fail (test.fail), so it shows nothing that works'
        : firstLine(result.errors?.[0]?.message ?? result.status);
    return { name, state: 'failed', why, red: true };
  });
}
