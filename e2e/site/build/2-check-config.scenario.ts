// specs/site-build-first-experiment.md, scenario 7: "A bad site config fails. check-config
// passes a correct config file. It fails, naming the key, for a config with an unknown key
// and for one with a value of the wrong type."
//
// The three config files are in harness/fixtures/site-config/. They were tried in real O3
// 11.0.0: it accepts the first silently and reports the other two in the browser console.
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { assemble, tail } from '../support/commands.js';
import { fixturesDir, repoRoot } from '../support/env.js';

const configModule = '@openmrs/esm-login-app';

function checkConfig(file: string) {
  return assemble(
    [
      'check-config',
      '--site',
      'sites/reference',
      '--config',
      path.relative(repoRoot, path.join(fixturesDir, 'site-config', file)),
    ],
    { timeoutMs: 5 * 60_000 },
  );
}

test('7. check-config passes a correct config file', { tag: '@candidate' }, async () => {
  const result = await checkConfig('correct.json');
  expect(result.timedOut, 'check-config finished').toBe(false);
  expect(result.code, `a correct config was rejected:\n${tail(result.output)}`).toBe(0);
});

test(
  '7. check-config fails for an unknown key, naming the key and its module',
  { tag: '@candidate' },
  async () => {
    const result = await checkConfig('unknown-key.json');
    expect(result.timedOut, 'check-config finished').toBe(false);
    expect(result.code, 'exit code for a config with an unknown key').not.toBe(0);
    expect(result.code, 'check-config ended by itself, not by a crash signal').not.toBeNull();
    expect(result.output, 'the message names the bad key').toContain('o4UnknownSetting');
    expect(result.output, 'the message names the module the key belongs to').toContain(
      configModule,
    );
  },
);

test(
  '7. check-config fails for a value of the wrong type, naming the key and its module',
  { tag: '@candidate' },
  async () => {
    const result = await checkConfig('wrong-type.json');
    expect(result.timedOut, 'check-config finished').toBe(false);
    expect(result.code, 'exit code for a config with a value of the wrong type').not.toBe(0);
    expect(result.code, 'check-config ended by itself, not by a crash signal').not.toBeNull();
    expect(result.output, 'the message names the bad key').toContain(
      'showPasswordOnSeparateScreen',
    );
    expect(result.output, 'the message names the module the key belongs to').toContain(
      configModule,
    );
  },
);
