// What the part "in O3" of `npm run check:module` does with a module's PIECES
// (specs/o4-modules.md, amendment 3, rule 30: "opens each page and piece, which must draw with no
// error and read their data"). For command/pieces-in-o3.scenario.ts.
//
// Two things are here:
//   - the made-up pieces (harness/fixtures/o4-module-made-up-pieces), a second made-up module, and
//     the copies of it, each declaring only what one check needs;
//   - a recorder: a few lines that stand between the command and the Docker backend, at the address
//     the command is given in OPENMRS_URL (which it gives on as O4_BACKEND_URL, rule 18). Every
//     made-up piece names itself, and the app it is in, in each call it makes, and makes one more
//     once its data is on the screen. So whether a piece was opened in O3, on whose chart, and
//     whether its data was read is seen at the backend's door, and not taken from the command's
//     own account of itself.
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openmrsUrl } from '../../fixtures/openmrs-rest.js';
import { run, tail, type Ran } from '../../site/support/commands.js';
import { accountOf } from './amendment-2.js';
import { repoRoot } from './env.js';
import { addFile } from './module.js';
import { partLines, type PartLine } from './test-backend.js';

const piecesDir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-pieces');

// ---------------------------------------------------------------------------------------------
// What a copy may declare. The names are the ones the pieces give themselves (src/pieces.js).
// ---------------------------------------------------------------------------------------------

interface Extension {
  name: string;
  slot: string;
  component: string;
  meta?: { slot: string; path: string; title: string };
}

export interface Declared {
  o4Routes?: { path: string; component: string }[];
  extensions?: Extension[];
  workspaces2?: { name: string; component: string; window: string }[];
  workspaceWindows2?: { name: string; group: string }[];
}

/** An entry of the patient chart's menu, and the piece on the page behind it. */
function chartPair(
  entry: [name: string, component: string],
  record: [name: string, component: string],
  at: string,
): Extension[] {
  const slot = `patient-chart-${at}-dashboard-slot`;
  return [
    {
      name: entry[0],
      slot: 'patient-chart-dashboard-slot',
      component: entry[1],
      meta: { slot, path: at, title: 'Made-up record' },
    },
    { name: record[0], slot, component: record[1] },
  ];
}

const inChartWindow = (
  ...panels: [name: string, component: string][]
): Pick<Declared, 'workspaces2' | 'workspaceWindows2'> => ({
  workspaces2: panels.map(([name, component]) => ({ name, component, window: `${name}-window` })),
  workspaceWindows2: panels.map(([name]) => ({ name: `${name}-window`, group: 'patient-chart' })),
});

const ownPage = { path: 'made-up-pieces', component: 'ownPage' };
export const changingPage = { path: 'made-up-pieces/of/:someone', component: 'ownPage' };

export const chartEntry = 'made-up-chart-entry';
export const chartRecord = 'made-up-chart-record';
export const chartRecordThrows = 'made-up-chart-record-throws';
export const chartRecordNoData = 'made-up-chart-record-no-data';
export const panel = 'made-up-panel';
export const panelThrows = 'made-up-panel-throws';
export const panelNoData = 'made-up-panel-no-data';
export const appMenuLink = 'made-up-app-menu-link';
export const appMenuLinkThrows = 'made-up-app-menu-link-throws';
export const helpEntry = 'made-up-help-entry';
export const nowherePiece = 'made-up-nowhere-piece';

const nowhere: Extension = {
  name: nowherePiece,
  slot: 'made-up-slot-no-page-has',
  component: 'nowherePiece',
};
const link: Extension = { name: appMenuLink, slot: 'app-menu-slot', component: 'appMenuLink' };

/** What each check's copy declares: what goes into its routes.json. */
export const declares = {
  /** No page; an entry in the chart's menu and the piece behind it. */
  chart: {
    extensions: chartPair(
      [chartEntry, 'chartEntry'],
      [chartRecord, 'chartRecord'],
      'made-up-record',
    ),
  },
  /** The twins: each piece on a chart page of its own, so that neither can be taken for the other. */
  chartFails: {
    extensions: [
      ...chartPair(
        ['made-up-chart-entry-1', 'chartEntryThrows'],
        [chartRecordThrows, 'chartRecordThrows'],
        'made-up-throws',
      ),
      ...chartPair(
        ['made-up-chart-entry-2', 'chartEntryNoData'],
        [chartRecordNoData, 'chartRecordNoData'],
        'made-up-no-data',
      ),
    ],
  },
  panel: {
    extensions: chartPair(
      [chartEntry, 'chartEntry'],
      [chartRecord, 'chartRecordWithPanel'],
      'made-up-record',
    ),
    ...inChartWindow([panel, 'panel']),
  },
  panelFails: {
    extensions: chartPair(
      [chartEntry, 'chartEntry'],
      [chartRecord, 'chartRecordWithFailingPanels'],
      'made-up-record',
    ),
    ...inChartWindow([panelThrows, 'panelThrows'], [panelNoData, 'panelNoData']),
  },
  appMenu: { o4Routes: [ownPage], extensions: [link] },
  appMenuFails: {
    o4Routes: [ownPage],
    extensions: [
      { name: appMenuLinkThrows, slot: 'app-menu-slot', component: 'appMenuLinkThrows' },
    ],
  },
  nothingToOpen: { extensions: [nowhere] },
  everything: {
    o4Routes: [ownPage, changingPage],
    extensions: [
      ...chartPair(
        [chartEntry, 'chartEntry'],
        [chartRecord, 'chartRecordWithPanel'],
        'made-up-record',
      ),
      link,
      { name: helpEntry, slot: 'help-menu-slot', component: 'helpEntry' },
      nowhere,
    ],
    ...inChartWindow([panel, 'panel']),
  },
} satisfies Record<string, Declared>;

const made: string[] = [];

/** A fresh copy of the made-up pieces, outside the repo, that declares what it is given. */
export function copyOfPieces(label: string, declared: Declared): string {
  const parent = mkdtempSync(path.join(tmpdir(), `o4-modules-check-${label}-`));
  made.push(parent);
  const dir = path.join(parent, 'pieces');
  cpSync(piecesDir, dir, { recursive: true });
  writeFileSync(path.join(dir, 'src', 'routes.json'), `${JSON.stringify(declared, null, 2)}\n`);
  return dir;
}

export function removePieces(): void {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
}

/** What the script of a copy that does not load in O3 throws while it is being loaded. */
export const loadFailure = 'made not to load by the check';

/**
 * Makes a copy's script one that O3 cannot load and O4 can: a file its start file imports throws
 * while it is being loaded. O3 then has nothing of the module, as when a library the module asks
 * its site for is not there. That itself cannot be made here: O4's build takes no library from the
 * site but the ones O3 shares too, and refuses the rest (README, "Pieces in O3").
 */
export function failToLoadInO3(moduleDir: string): void {
  addFile(
    moduleDir,
    'src/loaded.js',
    `// Added by a check: this module's script does not load in O3.\nimport { inO3 } from './data/reads.js';\n\nif (inO3()) throw new Error('${loadFailure}');\n\nexport const loaded = true;\n`,
  );
  const start = path.join(moduleDir, 'src', 'index.js');
  writeFileSync(start, `export { loaded } from './loaded.js';\n`, { flag: 'a' });
}

// ---------------------------------------------------------------------------------------------
// The recorder.
// ---------------------------------------------------------------------------------------------

/** One call a made-up piece made, as the backend's door saw it. */
export interface Seen {
  piece: string;
  app: string;
  /** It is the piece's word that its data is on the screen, not the reading of the data. */
  drawn: boolean;
  /** The patient it named, or whose record it read; '' when it named none. */
  patient: string;
  status: number;
}

function seenIn(url: string, status: number): Seen | undefined {
  const { pathname, searchParams } = new URL(url, 'http://localhost');
  const piece = searchParams.get('madeUpPiece');
  if (piece === null) return undefined;
  const read = /\/patient\/([^/]+)$/.exec(pathname)?.[1];
  return {
    piece,
    app: searchParams.get('madeUpIn') ?? '',
    drawn: searchParams.get('madeUpDrawn') === 'yes',
    patient: read ?? searchParams.get('madeUpPatient') ?? '',
    status,
  };
}

async function startRecorder(): Promise<{ url: string; seen: Seen[]; stop: () => void }> {
  const backend = new URL(openmrsUrl);
  const seen: Seen[] = [];
  const server = http.createServer((request, response) => {
    const url = request.url ?? '/';
    const onward = http.request(
      {
        host: backend.hostname,
        port: backend.port,
        method: request.method,
        path: url,
        headers: request.headers,
      },
      (answer) => {
        const one = seenIn(url, answer.statusCode ?? 0);
        if (one !== undefined) seen.push(one);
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
  return {
    url: `http://localhost:${String(port)}${backend.pathname}`,
    seen,
    stop: () => {
      server.close();
      server.closeAllConnections();
    },
  };
}

// ---------------------------------------------------------------------------------------------
// One run of the command, and what is read of it.
// ---------------------------------------------------------------------------------------------

export interface PiecesRun {
  ran: Ran;
  lines: PartLine[];
  account: string[];
  /** The calls the made-up pieces made in O3 (not in O4, where the same command opens them too). */
  inO3: Seen[];
  /** For a failed check's message. */
  said: string;
}

export async function checkPieces(folder: string): Promise<PiecesRun> {
  const recorder = await startRecorder();
  try {
    const ran = await run('npm', ['run', 'check:module', '--', folder], {
      timeoutMs: 45 * 60_000,
      env: { OPENMRS_URL: recorder.url },
    });
    const lines = partLines(ran.output);
    const inO3 = recorder.seen.filter((one) => one.app === 'o3');
    return {
      ran,
      lines,
      account: accountOf(ran.output, lines),
      inO3,
      said: `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(0)} s; the pieces' calls from O3: ${JSON.stringify(inO3)}\n${tail(ran.output, 100)}`,
    };
  } finally {
    recorder.stop();
  }
}

export type State = 'opened' | 'failed' | 'not opened' | 'not named' | 'unclear';

const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** The account's lines for "in O3" that hold a name, whole: not the start of a longer name. */
export function linesNaming(run: PiecesRun, name: string): string[] {
  const whole = new RegExp(`(^|[^\\w-/@])${escaped(name)}(?![\\w-/])`);
  return run.account.filter((line) => /\bin O3\b/.test(line) && whole.test(line));
}

/**
 * What the account says of one piece, workspace or page: exactly one of the three things. A name
 * given two of them is unclear. The words are the command's own (docs/design/modules-in-o3.md,
 * "The account").
 */
export function stateOf(run: PiecesRun, name: string): State {
  const lines = linesNaming(run, name);
  if (lines.length === 0) return 'not named';
  const states = new Set(
    lines.map((line): State => {
      if (/\bnot (opened|run)\b/i.test(line)) return 'not opened';
      if (/\b(RED|fail(s|ed)?|error|not drawn?|did not)\b/i.test(line)) return 'failed';
      return /\bopened\b/i.test(line) ? 'opened' : 'unclear';
    }),
  );
  const [only] = states;
  return states.size === 1 && only !== undefined ? only : 'unclear';
}

/** Whether a line gives a reason: words after the state, not the state alone. */
export const givesReason = (line: string): boolean =>
  /(\bbecause\b|\bfailed\b\s*[,:(]|\bopened\b\s*[,:(])\s*\S+(\s+\S+){2,}/i.test(line);
