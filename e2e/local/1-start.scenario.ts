// specs/local-view.md, scenarios 1, 12 (first half), 9, 2, 3 and 4 (first half): one
// command from a fresh clone, and what is there when it has finished.
import { expect, test } from '@playwright/test';
import {
  addressPorts,
  contractScript,
  giveUpSeconds,
  o3Origin,
  o4Origin,
  versionAddress,
} from './support/env.js';
import { describeContainers, dockerProblem, runningContainers } from './support/docker.js';
import { connects, get, networkAddresses } from './support/http.js';
import { findBySearch, logIn, openBrowser, openChart, seeLoginPage } from './support/browser.js';
import { lastLines, missingFromLastLines } from './support/messages.js';
import { hostPorts, networkExposure } from './support/ports.js';
import { saveSyntheticPatient } from './support/rest.js';
import { describeRun, requireReady, runLocal, scriptProblem } from './support/run.js';
import { note, readState, setNote, updateState } from './support/state.js';
import { givesCommit } from './support/version.js';

test(
  'Before anything: the script is there and the machine is free for a first start',
  { tag: '@release' },
  async () => {
    const script = scriptProblem();
    expect(script, script ?? '').toBeNull();

    const dockerWords = await dockerProblem();
    expect(
      dockerWords,
      `Docker does not answer on this machine, so nothing can be checked:\n${dockerWords ?? ''}`,
    ).toBeNull();

    // Scenario 1 is about a first start. Containers that are already running would either be
    // taken for the script's own or hold its ports.
    const running = await runningContainers();
    expect(
      running.map((c) => c.name),
      `Containers are already running on this machine:\n${describeContainers(running)}\n` +
        "check:local measures a first start and reads every running container as the script's own. " +
        'Stop them first (for the harness backend: docker compose -f openmrs/docker-compose.yml down).',
    ).toEqual([]);

    for (const port of addressPorts) {
      expect(
        await connects('127.0.0.1', port),
        `Something already answers on port ${String(port)}. Stop it and run check:local again.`,
      ).toBe(false);
    }
    setNote('machineFree', 'yes');
  },
);

test(
  '1. One command from a fresh copy: `up` ends with exit code 0 and its last lines give the addresses, the login and the time',
  { tag: '@release' },
  async () => {
    const problem = scriptProblem();
    if (problem !== null) throw new Error(problem);
    note('machineFree', 'Before anything');

    const up = await runLocal('up', { timeoutSeconds: giveUpSeconds.firstUp });
    updateState((state) => {
      state.firstUpOutput = up.output;
    });
    expect(
      up.code,
      `The first up, on a fresh clone, must end with exit code 0.\n${describeRun(up)}`,
    ).toBe(0);
    const containers = await runningContainers();
    updateState((state) => {
      state.containers = containers;
    });
    console.log(
      `First up: ${up.seconds.toFixed(0)} s. Containers running:\n${describeContainers(containers)}`,
    );

    expect(
      missingFromLastLines(up.output),
      `The last lines of the first up do not give everything the spec lists. They were:\n${lastLines(up.output)}`,
    ).toEqual([]);
  },
);

test(
  '12. Nothing runs natively (first half): `up` succeeded with only docker, git and basic shell tools to be found, and left no process running outside Docker',
  { tag: '@release' },
  () => {
    const problem = scriptProblem();
    if (problem !== null) throw new Error(problem);
    const first = readState().runs.find((run) => run.command === 'up');
    if (first === undefined) throw new Error('The first up was never run. See scenario 1 above.');
    // Every run of the script in this command gets the bare command path (support/bare-path.ts):
    // no Node, npm, Java or database client can be found on it.
    expect(first.code, 'the first up, run with the bare command path, ended with exit code 0').toBe(
      0,
    );
    expect(
      first.leftBehind,
      'processes the first up started that were still running outside Docker two seconds after it finished',
    ).toEqual([]);
  },
);

test(
  "9. Only this computer: every published port is bound to 127.0.0.1, including the backend's",
  { tag: '@release' },
  async () => {
    requireReady();
    const containers = await runningContainers();
    const ports = hostPorts(containers);
    console.log(`Published ports: ${ports.join(', ')}`);
    for (const port of addressPorts) {
      expect(
        ports,
        `port ${String(port)} of the spec's addresses is published by a container`,
      ).toContain(port);
    }
    expect(networkExposure(containers), 'ports open to the network').toEqual([]);

    // And as another computer would see it: no published port answers on this machine's
    // network addresses.
    const reachable: string[] = [];
    for (const address of networkAddresses()) {
      for (const port of ports) {
        if (await connects(address, port)) reachable.push(`${address}:${String(port)}`);
      }
    }
    expect(reachable, "published ports that answer on the machine's network addresses").toEqual([]);
  },
);

test(
  '2. O4 is there and works: login page, log in as admin, home page, a synthetic patient found by search, the chart opens',
  { tag: '@release' },
  async ({ browser }) => {
    requireReady();
    const patient = await saveSyntheticPatient('found');
    const visit = await openBrowser(browser, o4Origin);
    await logIn(visit);
    await findBySearch(visit, patient);
    await openChart(visit, patient);
    await visit.context.close();
  },
);

test(
  '3. O3 is beside it, on the same data: the O3 login page appears, and a patient saved through the O4 address is found at the O3 address',
  { tag: '@release' },
  async ({ browser }) => {
    requireReady();
    const visit = await openBrowser(browser, o3Origin);
    // Standard O3 joins its modules in the browser from an import map; O4 has none. That is
    // how the check knows the page at this address is O3 as shipped and not a second O4.
    const importMaps: string[] = [];
    visit.page.on('response', (response) => {
      if (/importmap[^/]*\.json/.test(response.url()) && response.ok())
        importMaps.push(response.url());
    });
    await seeLoginPage(visit);
    const inPage = await visit.page.locator('script[type*="importmap"]').count();
    expect(
      importMaps.length + inPage > 0,
      `The page at ${o3Origin}/openmrs/spa uses no import map, so it is not standard O3 as OpenMRS ships it.`,
    ).toBe(true);

    const patient = await saveSyntheticPatient('shared', o4Origin);
    await logIn(visit);
    await findBySearch(visit, patient);
    await visit.context.close();
  },
);

test(
  '4. You can tell which O4 you are looking at (first half): the o4-version address and `status` both give the checked-out commit',
  { tag: '@release' },
  async () => {
    requireReady();
    const { head, branch } = readState();

    const version = await get(versionAddress);
    expect(
      version.status,
      `${versionAddress} answered HTTP ${String(version.status)}:\n${version.body.slice(0, 500)}`,
    ).toBe(200);
    expect(
      givesCommit(version.body, head),
      `${versionAddress} does not give the commit that is checked out (${head}). It said:\n${version.body.slice(0, 1000)}`,
    ).toBe(true);
    if (branch !== null) {
      expect(version.body, `${versionAddress} gives the branch`).toContain(branch);
    }
    setNote('cleanVersion', version.body);

    const status = await runLocal('status', { timeoutSeconds: giveUpSeconds.status });
    expect(status.code, describeRun(status)).toBe(0);
    expect(
      givesCommit(status.output, head),
      `\`${contractScript} status\` does not give the commit that is checked out (${head}).\n${describeRun(status)}`,
    ).toBe(true);
    if (branch !== null) {
      expect(status.output, `\`${contractScript} status\` gives the branch`).toContain(branch);
    }
    setNote('cleanStatus', status.output);
  },
);
