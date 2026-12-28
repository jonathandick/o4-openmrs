// What a panel is handed and what "opened" means, in the part "in O3" of `npm run check:module`
// (docs/design/modules-in-o3-amendment-4.md), for command/handed-in-o3.scenario.ts. Every fact here
// comes from the amendment, above all from its section "The interface, for whoever writes the
// checks"; the part's code was not read.
//
// The copies are of the made-up pieces, with harness/fixtures/o4-module-made-up-handed/ put in and
// an `o4Check.inO3` of their own. The recorder is like the one of amendment-3-pieces.ts, and keeps
// more: every call, whole, with the address of the page it came from. So the check can hold the
// account's line to the very address the backend was asked for, and can see O3's own calls.
import { cpSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { openmrsUrl, restGet, restPost, type Results } from '../../fixtures/openmrs-rest.js';
import { saveSyntheticPatient } from '../../backend/support/openmrs.js';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { accountOf } from './amendment-2.js';
import { copyOfPieces, type Declared, type PiecesRun, type Seen } from './amendment-3-pieces.js';
import { repoRoot } from './env.js';
import { partLines, setO4Check } from './test-backend.js';

const handedDir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-handed');

/** `o4Check.inO3`. Its parts are `unknown` where a check declares something wrong on purpose. */
export interface InO3 {
  patient?: { name?: string; because?: string };
  workspaces?: Record<string, { handed?: unknown; shows?: unknown; otherPatients?: unknown }>;
  pieces?: Record<string, { shows?: unknown }>;
}

/** The side panels a copy declares, each in a window of the patient's chart. */
export const panels = (...of: [name: string, component: string][]): Declared => ({
  workspaces2: of.map(([name, component]) => ({ name, component, window: `${name}-window` })),
  workspaceWindows2: of.map(([name]) => ({ name: `${name}-window`, group: 'patient-chart' })),
});

/** An entry of the chart's menu, and the pieces in the entry's own slot. */
export const chartPage = (
  entry: [name: string, component: string],
  at: string,
  ...pieces: [name: string, component: string][]
): NonNullable<Declared['extensions']> => {
  const slot = `patient-chart-${at}-dashboard-slot`;
  return [
    {
      name: entry[0],
      slot: 'patient-chart-dashboard-slot',
      component: entry[1],
      meta: { slot, path: at, title: 'Made-up page' },
    },
    ...pieces.map(([name, component]) => ({ name, slot, component })),
  ];
};

/** A fresh copy that declares these pieces and panels and this `o4Check.inO3`. */
export function copyHanded(label: string, declared: Declared, inO3: InO3 | undefined): string {
  const dir = copyOfPieces(`handed-${label}`, declared);
  cpSync(handedDir, dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'src', 'index.js'),
    `\n// Added by a check (support/amendment-4.ts).\nexport * from './handed.js';\n`,
    { flag: 'a' },
  );
  if (inO3 !== undefined) setO4Check(dir, { inO3 });
  return dir;
}

/** One call, as the backend's door saw it. */
export interface Call {
  method: string;
  /** The address from `/ws/` on, with its query: as the account gives one. */
  address: string;
  status: number;
  /** The made-up piece that made it and the app it was in; '' when it is not a made-up piece's. */
  piece: string;
  app: string;
  /** The page it came from, by the browser's own word. */
  from: string;
}

export interface HandedRun extends PiecesRun {
  /** Every call of the command's whole run, in order. */
  calls: Call[];
}

/** The backend's FHIR side refuses a word it does not know, so the made-up pieces' go no further. */
const withoutOurWords = (url: string): string => url.replace(/&madeUp(Piece|In)=[^&]*/g, '');

export async function checkHanded(folder: string): Promise<HandedRun> {
  const backend = new URL(openmrsUrl);
  const calls: Call[] = [];
  const server = http.createServer((request, response) => {
    const url = request.url ?? '/';
    const onward = http.request(
      {
        host: backend.hostname,
        port: backend.port,
        method: request.method,
        path: url.includes('/ws/fhir2/') ? withoutOurWords(url) : url,
        headers: request.headers,
      },
      (answer) => {
        const { searchParams } = new URL(url, 'http://localhost');
        calls.push({
          method: request.method ?? '',
          address: url.replace(/^.*?(?=\/ws\/)/, ''),
          status: answer.statusCode ?? 0,
          piece: searchParams.get('madeUpPiece') ?? '',
          app: searchParams.get('madeUpIn') ?? '',
          from: request.headers.referer ?? '',
        });
        response.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(response);
      },
    );
    onward.on('error', (error) => {
      if (!response.headersSent) response.writeHead(502);
      response.end(String(error));
    });
    request.pipe(onward);
  });
  await new Promise<void>((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, 'localhost', resolve);
  });
  const { port } = server.address() as AddressInfo;
  try {
    const ran: Ran = await run('npm', ['run', 'check:module', '--', folder], {
      timeoutMs: 45 * 60_000,
      env: { OPENMRS_URL: `http://localhost:${String(port)}${backend.pathname}` },
    });
    const lines = partLines(ran.output);
    const own = calls.filter((one) => one.app === 'o3');
    return {
      ran,
      lines,
      calls,
      account: accountOf(ran.output, lines),
      inO3: own.map((one): Seen => ({
        piece: one.piece,
        app: one.app,
        drawn: one.address.includes('madeUpDrawn=yes'),
        patient: '',
        status: one.status,
      })),
      said: `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s; the pieces' calls from O3:\n${own.map((one) => `  ${one.piece}: ${one.method} ${one.address} ${String(one.status)}`).join('\n')}\n${tail(ran.output, 100)}`,
    };
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

/** The calls a made-up piece made in O3 for its record, and not its word that it is drawn. */
export const askedBy = (run: HandedRun, piece: string): Call[] =>
  run.calls.filter(
    (one) => one.piece === piece && one.app === 'o3' && !one.address.includes('madeUpDrawn='),
  );

/** What a made-up piece said, from O3 and once it was on the screen, that it was handed. */
export function handedTo(run: HandedRun, piece: string): Record<string, unknown> | undefined {
  const word = run.calls.find(
    (one) => one.piece === piece && one.app === 'o3' && one.address.includes('madeUpDrawn='),
  );
  if (word === undefined) return undefined;
  const text = new URL(word.address, 'http://localhost').searchParams.get('madeUpHanded') ?? '{}';
  return JSON.parse(text) as Record<string, unknown>;
}

/** The account's lines for the part, without the spaces before them, nor the table's own line. */
export const inO3Lines = (run: HandedRun): string[] =>
  run.account
    .map((line) => line.trim())
    .filter((line) => line.startsWith('in O3:') && !/^in O3: (passed|RED)$/.test(line));

export interface Patient {
  uuid: string;
  name: string;
  identifier: string;
}

/** The one patient of the test backend with exactly this name, asked for by the check itself. */
export async function patientOf(name: string): Promise<Patient> {
  const { results } = await restGet<
    Results<{ uuid: string; person: { display: string }; identifiers: { identifier: string }[] }>
  >(
    `/patient?q=${encodeURIComponent(name)}&v=custom:(uuid,person:(display),identifiers:(identifier))`,
  );
  const [one, second] = results.filter((patient) => patient.person.display === name);
  if (one === undefined || second !== undefined) {
    throw new Error(`the test backend has not exactly one patient of the name ${name}`);
  }
  return { uuid: one.uuid, name, identifier: one.identifiers[0]?.identifier ?? '' };
}

/** The family name of the made-up patient who has died. */
const deadFamilyName = 'Madeupdead';

/** The patients of the test backend the search gives for a name, as it answers when asked so. */
export async function searchedFor(name: string, more = ''): Promise<string[]> {
  const { results } = await restGet<Results<{ uuid: string }>>(
    `/patient?q=${encodeURIComponent(name)}&v=custom:(uuid)${more}`,
  );
  return results.map((one) => one.uuid);
}

/** A made-up patient who has died: the one an earlier run saved, else a new one. */
export async function deadPatient(): Promise<{ uuid: string; name: string }> {
  const name = `Synthetic ${deadFamilyName}`;
  const there = await searchedFor(name, '&includeDead=true');
  const uuid = there[0] ?? (await saveSyntheticPatient(deadFamilyName)).uuid;
  // Said again for one that is there, in case a run stopped between the two calls. OpenMRS refuses
  // a dead person without a cause of death, coded or not.
  await restPost(`/person/${uuid}`, {
    dead: true,
    deathDate: '2026-01-05',
    causeOfDeathNonCoded: 'Synthetic test record',
  });
  return { uuid, name };
}
