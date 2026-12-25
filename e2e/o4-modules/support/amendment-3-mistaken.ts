// Copies of the made-up pieces that each show something the part "in O3" of
// `npm run check:module` could mistake for something else (specs/o4-modules.md, amendment 3, rule
// 30), for command/mistaken-in-o3.scenario.ts.
//
// The eleven faults of docs/trials/modules-in-o3-planted-faults-2.md that slipped every check did
// so because every made-up piece that failed threw or had a failed call: none was only empty, none
// failed in one place and drew in another, none had a good one after it. What the copies gain is
// kept in harness/fixtures/o4-module-made-up-mistaken/. The command is run by `checkPieces`
// (amendment-3-pieces.ts), with its recorder before the backend.
import { cpSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { restGet, type Results } from '../../fixtures/openmrs-rest.js';
import { copyOfPieces, type Declared, type PiecesRun, type Seen } from './amendment-3-pieces.js';
import { repoRoot } from './env.js';

const mistakenDir = path.join(repoRoot, 'harness/fixtures/o4-module-made-up-mistaken');

/** What a routes.json may declare here: also a workspace in O3's older form. */
interface DeclaredHere extends Declared {
  workspaces?: { name: string; component: string; title: string; type: string }[];
}

export const wideRecord = 'made-up-wide-record';
export const emptyRecord = 'made-up-empty-record';
export const otherPatientRecord = 'made-up-other-patient-record';
export const emptyLink = 'made-up-empty-link';
export const titleOnlyFirst = 'made-up-title-only-first';
export const goodPanel = 'made-up-good-panel';
export const titleOnlyAfter = 'made-up-title-only-after';
export const topBarPiece = 'made-up-top-bar-piece';
export const linkNoData = 'made-up-link-no-data';
export const part = 'made-up-part';
export const partTwo = 'made-up-part-two';
export const goodLink = 'made-up-good-link';
export const lonePanel = 'made-up-lone-panel';
export const olderPanel = 'made-up-older-panel';
export const ownPage = 'made-up-pieces';

/** The window the refused workspace asks for: no entry of `workspaceWindows2` has the name. */
export const undeclaredWindow = 'made-up-window-not-declared';

const wideSlot = 'patient-chart-made-up-wide-dashboard-slot';
const inAppMenu = (name: string, component: string) => ({ name, slot: 'app-menu-slot', component });
const goodAppMenuLink = inAppMenu(goodLink, 'goodLink');
const chartWindow = (name: string) => ({ name: `${name}-window`, group: 'patient-chart' });
const inOwnWindow = (name: string, component: string) => ({
  name,
  component,
  window: `${name}-window`,
});

/** What each copy declares: what goes into its routes.json. */
const declares = {
  /**
   * Whatever is wrong here is only empty in O3, with no error and no failed call; and good things
   * stand beside and before it.
   */
  empty: {
    extensions: [
      {
        name: 'made-up-wide-entry',
        slot: 'patient-chart-dashboard-slot',
        component: 'wideEntry',
        meta: { slot: wideSlot, path: 'made-up-wide', title: 'Made-up wide' },
      },
      { name: wideRecord, slot: wideSlot, component: 'wideRecord' },
      { name: emptyRecord, slot: wideSlot, component: 'emptyRecord' },
      { name: otherPatientRecord, slot: wideSlot, component: 'otherPatientRecord' },
      inAppMenu(emptyLink, 'emptyLink'),
    ],
    workspaces2: [
      inOwnWindow(titleOnlyFirst, 'titleOnlyFirst'),
      inOwnWindow(goodPanel, 'goodPanel'),
      inOwnWindow(titleOnlyAfter, 'titleOnlyAfter'),
    ],
    workspaceWindows2: [titleOnlyFirst, goodPanel, titleOnlyAfter].map(chartWindow),
  },
  /** It throws on the home page, where it is found first, and draws on the module's own page. */
  failsInOnePlace: {
    o4Routes: [{ path: ownPage, component: 'ownPage' }],
    extensions: [{ name: topBarPiece, slot: 'top-nav-actions-slot', component: 'topBarPiece' }],
  },
  /** One whose call fails; one no page has a place for; and a good one, last. */
  oneAfterAnother: {
    extensions: [
      inAppMenu(linkNoData, 'linkNoData'),
      { name: part, slot: 'made-up-slot-no-page-has', component: 'part' },
      { name: partTwo, slot: 'help-menu-slot', component: 'partTwo' },
    ],
  },
  refused: {
    extensions: [goodAppMenuLink],
    workspaces2: [{ name: lonePanel, component: 'lonePanel', window: undeclaredWindow }],
  },
  olderForm: {
    extensions: [goodAppMenuLink],
    workspaces: [
      { name: olderPanel, component: 'lonePanel', title: 'Made-up older panel', type: 'made-up' },
    ],
  },
  nothing: {},
} satisfies Record<string, DeclaredHere>;

export type Mistaken = keyof typeof declares;

/** A fresh copy of the made-up pieces with the fixture in it, that declares what it is given. */
export function copyThatMisleads(what: Mistaken): string {
  const dir = copyOfPieces(`mistaken-${what}`, {});
  cpSync(mistakenDir, dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'src', 'routes.json'),
    `${JSON.stringify(declares[what], null, 2)}\n`,
  );
  writeFileSync(
    path.join(dir, 'src', 'index.js'),
    `\n// Added by a check (support/amendment-3-mistaken.ts).\nexport * from './mistaken.js';\n`,
    { flag: 'a' },
  );
  return dir;
}

/** The calls one piece made from O3, and its word that its data was on the screen. */
export const callsOf = (run: PiecesRun, name: string): Seen[] =>
  run.inO3.filter((one) => one.piece === name);

/** The patient whose chart the part opens (the design page: `SMOKE_PATIENT`, else this one). */
export const namedPatient = process.env['SMOKE_PATIENT'] ?? 'Joshua Johnson';

/** The backend's patients of exactly that name, asked for by the check itself. */
export async function patientsNamed(name: string): Promise<string[]> {
  const { results } = await restGet<Results<{ uuid: string; person: { display: string } }>>(
    `/patient?q=${encodeURIComponent(name)}&v=custom:(uuid,person:(display))`,
  );
  return results.filter((one) => one.person.display === name).map((one) => one.uuid);
}
