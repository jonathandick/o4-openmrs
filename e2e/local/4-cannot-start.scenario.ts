// specs/local-view.md, scenario 10: plain messages when it cannot start. In each case the
// command must stop with a non-zero exit code, start nothing, and print what is wrong and
// what to do. Everything is stopped first, so "starts nothing" can be seen.
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { addressPorts, giveUpSeconds, workDir } from './support/env.js';
import { describeContainers, docker, runningContainers } from './support/docker.js';
import { occupy } from './support/http.js';
import {
  dockerNotRunningMentions,
  loginMentions,
  plainMessageProblems,
  portInUseMentions,
  type Mention,
} from './support/messages.js';
import { describeRun, runLocal, scriptProblem, type LocalRun } from './support/run.js';
import { readState } from './support/state.js';

/** Stop everything, and return what is running then (normally nothing). */
async function stopEverything(): Promise<string[]> {
  const problem = scriptProblem();
  if (problem !== null) throw new Error(problem);
  const down = await runLocal('down', { timeoutSeconds: giveUpSeconds.down });
  expect(down.code, `Everything must be stopped before this case.\n${describeRun(down)}`).toBe(0);
  return (await runningContainers()).map((c) => c.id);
}

/** The three things scenario 10 asks of every case. */
async function expectPlainRefusal(
  up: LocalRun,
  runningBefore: string[],
  mentions: Mention[],
): Promise<void> {
  expect(up.timedOut, `The command did not stop by itself.\n${describeRun(up)}`).toBe(false);
  expect(up.code, `The command must stop with a non-zero exit code.\n${describeRun(up)}`).not.toBe(
    0,
  );
  const started = (await runningContainers()).filter((c) => !runningBefore.includes(c.id));
  expect(
    started.map((c) => c.name),
    `The command must start nothing, but these containers are running now:\n${describeContainers(started)}`,
  ).toEqual([]);
  expect(plainMessageProblems(up.output, mentions), `The message was:\n${up.output}`).toEqual([]);
}

test('10. Plain message when Docker is not running', { tag: '@release' }, async () => {
  const before = await stopEverything();
  // Docker cannot be switched off under the checks' own feet, so the script is pointed at a
  // Docker that is not there. To the script that is the same thing: docker does not answer.
  const up = await runLocal('up', {
    timeoutSeconds: giveUpSeconds.cannotStart,
    env: {
      DOCKER_HOST: `unix://${path.join(workDir, 'no-docker-here.sock')}`,
      DOCKER_CONTEXT: undefined,
    },
  });
  await expectPlainRefusal(up, before, dockerNotRunningMentions);
});

for (const port of addressPorts) {
  test(
    `10. Plain message when port ${String(port)} is already in use: the message names the port`,
    { tag: '@release' },
    async () => {
      const before = await stopEverything();
      const release = await occupy(port);
      try {
        const up = await runLocal('up', { timeoutSeconds: giveUpSeconds.cannotStart });
        await expectPlainRefusal(up, before, portInUseMentions(port));
      } finally {
        await release();
      }
    },
  );
}

// ---------------------------------------------------------------------------------------
// The registry login. A login only matters when images have to be downloaded, so the
// registry's images are removed from this machine first (they are downloaded again by the
// next thing that needs them). Docker's settings folder is swapped for one made here.

function registryImages(): string[] {
  const images = [...new Set(readState().containers.map((c) => c.image))].filter((image) =>
    image.startsWith('ghcr.io/'),
  );
  if (readState().containers.length === 0) {
    throw new Error(
      'This case needs to know which images the project uses, and the first up never succeeded. See scenario 1 above.',
    );
  }
  if (images.length === 0) {
    throw new Error(
      "None of the project's containers runs an image from ghcr.io, so there is no registry login to miss. " +
        "The spec says the pre-filled backend images come from GitHub's container registry.",
    );
  }
  return images;
}

function dockerSettings(name: string, config: unknown): string {
  const dir = path.join(workDir, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'config.json'), JSON.stringify(config));
  // Keep docker's own add-ons (compose, buildx) findable if they live in the settings folder.
  const real = path.join(
    process.env['DOCKER_CONFIG'] ?? path.join(os.homedir(), '.docker'),
    'cli-plugins',
  );
  if (existsSync(real) && !existsSync(path.join(dir, 'cli-plugins'))) {
    symlinkSync(real, path.join(dir, 'cli-plugins'));
  }
  return dir;
}

async function loginCase(settingsDir: string, what: string): Promise<void> {
  const before = await stopEverything();
  const images = registryImages();
  const env = { ...process.env, DOCKER_CONFIG: settingsDir };

  // Is this machine really in the case? If the registry hands the images over anyway, the
  // case cannot be produced here and nothing can be concluded.
  const probe = await docker(['manifest', 'inspect', images[0] ?? ''], {
    env,
    timeoutSeconds: 120,
  });
  test.skip(
    probe.code === 0,
    `Not checked: with ${what}, GitHub's registry still hands over ${images[0] ?? ''}. ` +
      'The images are public, or this machine is logged in from outside. The spec assumes private images; see README.md.',
  );

  for (const image of images) {
    const removed = await docker(['image', 'rm', '--force', image], { timeoutSeconds: 300 });
    if (removed.code !== 0 && !/No such image/i.test(removed.stderr)) {
      throw new Error(`The check could not remove ${image} from this machine:\n${removed.stderr}`);
    }
  }
  const up = await runLocal('up', {
    timeoutSeconds: giveUpSeconds.cannotStart,
    env: { DOCKER_CONFIG: settingsDir },
  });
  await expectPlainRefusal(up, before, loginMentions);
}

test(
  '10. Plain message when the registry login is missing: the message gives the steps to log in',
  { tag: '@release' },
  async () => {
    await loginCase(dockerSettings('docker-settings-no-login', {}), 'no login');
  },
);

test(
  '10. Plain message when the registry login is refused: the message gives the steps to log in',
  { tag: '@release' },
  async () => {
    // A made-up name and token that GitHub cannot accept.
    const auth = btoa('o4-check-local-nobody:not-a-real-token');
    await loginCase(
      dockerSettings('docker-settings-refused-login', { auths: { 'ghcr.io': { auth } } }),
      'a login the registry refuses',
    );
  },
);
