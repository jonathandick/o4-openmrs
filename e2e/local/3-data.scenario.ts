// specs/local-view.md, scenarios 7, 12 (second half) and 8: stopping keeps the data, after
// `down` nothing of the project runs, and `reset` returns the data to its starting state.
// These stop, start and wipe the backend. Synthetic data only.
import { expect, test } from '@playwright/test';
import { giveUpSeconds, o3Origin, o4Origin, restartUpLimitSeconds } from './support/env.js';
import { logIn, openBrowser } from './support/browser.js';
import { runningContainers, sameProject } from './support/docker.js';
import { patientState, saveSyntheticPatient } from './support/rest.js';
import { describeRun, requireReady, runLocal, scriptProblem } from './support/run.js';
import { note, readState, setNote } from './support/state.js';

test(
  `7. Stopping keeps the data: a patient saved before down is still there after up, and that up took no more than ${String(restartUpLimitSeconds)} seconds`,
  { tag: '@release' },
  async () => {
    requireReady();
    const patient = await saveSyntheticPatient('keptoverdown');

    const down = await runLocal('down', { timeoutSeconds: giveUpSeconds.down });
    // What scenario 12 asks about the moment after down, looked at now and judged below.
    const stillRunning = sameProject(await runningContainers(), readState().containers);
    setNote(
      'afterDown',
      JSON.stringify({
        containers: stillRunning.map((c) => c.name),
        leftBehind: down.leftBehind.map((p) => p.command),
      }),
    );
    expect(down.code, describeRun(down)).toBe(0);

    const up = await runLocal('up', { timeoutSeconds: giveUpSeconds.quickUp });
    expect(up.code, describeRun(up)).toBe(0);
    expect(
      up.seconds,
      `up after down took ${up.seconds.toFixed(1)} s; the limit is ${String(restartUpLimitSeconds)} s.`,
    ).toBeLessThanOrEqual(restartUpLimitSeconds);
    expect(await patientState(patient.uuid), `${patient.fullName}, saved before down`).toBe(
      'there',
    );
  },
);

test(
  '12. Nothing runs natively (second half): after down, no container of the project is running and no process is left outside Docker',
  { tag: '@release' },
  () => {
    const problem = scriptProblem();
    if (problem !== null) throw new Error(problem);
    const seen = JSON.parse(note('afterDown', 'scenario 7')) as {
      containers: string[];
      leftBehind: string[];
    };
    expect(seen.containers, 'containers of the project still running after down').toEqual([]);
    expect(
      seen.leftBehind,
      'processes down started that were still running outside Docker',
    ).toEqual([]);
  },
);

test(
  '8. Reset: a saved patient is gone after reset, and both addresses work again without another command',
  { tag: '@release' },
  async ({ browser }) => {
    requireReady();
    const patient = await saveSyntheticPatient('goneafterreset');
    expect(await patientState(patient.uuid), `${patient.fullName} is saved before the reset`).toBe(
      'there',
    );

    const reset = await runLocal('reset', { timeoutSeconds: giveUpSeconds.reset });
    expect(reset.code, describeRun(reset)).toBe(0);
    console.log(`reset took ${reset.seconds.toFixed(0)} s`);

    // No waiting and no other command between the reset and these.
    expect(await patientState(patient.uuid), `${patient.fullName} after the reset`).toBe('gone');
    for (const origin of [o4Origin, o3Origin]) {
      const visit = await openBrowser(browser, origin);
      await logIn(visit);
      await visit.context.close();
    }
  },
);
