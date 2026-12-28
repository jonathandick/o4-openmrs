// docs/design/modules-in-o3-amendment-4.md: what the part "in O3" of `npm run check:module --
// <folder>` hands a side panel (O3's word: workspace), and what it takes for "opened". Moment 2,
// with the Docker backend.
//
// Written on 27 Dec 2026 by a checks session from the amendment and its section "The interface,
// for whoever writes the checks", without reading the part's code: a second reading of the text.
// The numbers 1 to 12 are the interface's. README, "What a panel is handed", has the table, and
// what each check takes from the amendment's rules beyond those twelve.
//
// Ten runs of the command. Every copy passes the command's five other parts, so whatever is red
// is red in O3 alone.
import { expect, test } from '@playwright/test';
import {
  givesReason,
  linesNaming,
  removePieces,
  stateOf,
  type State,
} from '../support/amendment-3-pieces.js';
import { namedPatient } from '../support/amendment-3-mistaken.js';
import {
  askedBy,
  chartPage,
  checkHanded,
  copyHanded,
  deadPatient,
  handedTo,
  inO3Lines,
  panels,
  patientOf,
  searchedFor,
  type HandedRun,
  type InO3,
  type Patient,
} from '../support/amendment-4.js';
import { marks } from '../support/marks.js';
import { firstAt, fiveParts, inO3Part } from '../support/test-backend.js';

/**
 * The project owner's decision of 28 Dec 2026 (the amendment, "Decided by the project owner", 4): a
 * chart page whose module declares no text it must show FAILS, until the module declares one. This
 * one line is all of this file that hangs on it: 'opened' holds the part to what was built before
 * the decision. (Existing checks have chart pages that declare no text and expect them opened: 52a,
 * 52b, 52d, 52e and 53e of pieces-in-o3.scenario.ts, and 52j of mistaken-in-o3.scenario.ts. They
 * will turn red when the decision is built, until their made-up modules declare a text.)
 */
const aChartPageThatDeclaresNoText = 'failed' as 'opened' | 'failed';

test.setTimeout(50 * 60_000);

test.afterAll(() => {
  removePieces();
});

// ---------------------------------------------------------------------------------------------
// What each copy declares.
// ---------------------------------------------------------------------------------------------

/** The text every made-up form draws, and one it never does. */
const drawn = 'Made-up amount';
const neverDrawn = 'Made-up thing nobody draws';

const whoseRecords = 'It copies the address of a made-up contact from the record of that contact.';
const whyThisPatient = 'The made-up piece for women is hidden on every other chart.';
const whyADeadPatient = 'The made-up page is about a patient who has died.';

/** A made-up woman of the test backend: the made-up piece for women shows on her chart. */
const aWoman = 'Mary Smith';
/** A made-up patient who is not the open one, for the panels that read another record. */
const contactName = 'Betty Williams';

const womensPieces = {
  extensions: chartPage(
    ['made-up-first-entry', 'firstEntry'],
    'made-up-first',
    ['made-up-first-page', 'visitsPage'],
    ['made-up-for-women', 'forWomen'],
  ),
  ...panels(['made-up-visits', 'visits']),
};
const womensNames = [
  'made-up-first-entry',
  'made-up-first-page',
  'made-up-for-women',
  'made-up-visits',
];
const womens = (patient?: InO3['patient']): InO3 => ({
  ...(patient === undefined ? {} : { patient }),
  pieces: {
    'made-up-first-page': { shows: ['Made-up first page'] },
    'made-up-for-women': { shows: ['Made-up, for women'] },
  },
});

const copies = {
  /** Every panel is right, each for a reason of its own: the part passes. */
  good: ({ uuid: contact }: Patient) =>
    copyHanded(
      'good',
      panels(
        ['made-up-form-declared', 'formDeclared'],
        ['made-up-visits', 'visits'],
        ['made-up-named', 'named'],
        ['made-up-thing', 'thing'],
        ['made-up-stand-ins', 'standIns'],
        ['made-up-other-declared', 'otherDeclared'],
        ['made-up-own-person', 'ownPersonPanel'],
      ),
      {
        workspaces: {
          'made-up-form-declared': { shows: [drawn] },
          'made-up-visits': { otherPatients: whoseRecords },
          'made-up-thing': { handed: { thing: 'Made-up thing' }, shows: ['Made-up thing', drawn] },
          'made-up-stand-ins': {
            handed: {
              who: '{patient}',
              note: 'A made-up note about {patient.name}',
              number: '{patient.identifier}',
              amount: 500,
              within: { list: ['{patient}'] },
            },
            shows: ['{patient.name}', 'Number {patient.identifier}'],
          },
          'made-up-other-declared': {
            handed: { contact },
            shows: [drawn],
            otherPatients: whoseRecords,
          },
          'made-up-own-person': { shows: [drawn] },
        },
      },
    ),
  /**
   * Every panel draws, and every one is wrong but the first. That one is here, and not among the
   * good ones, so that what it finds does not hide what they show.
   */
  bad: ({ uuid: contact }: Patient) =>
    copyHanded(
      'bad',
      panels(
        ['made-up-fhir-reference', 'fhirReference'],
        ['made-up-form', 'form'],
        ['made-up-empty-answered', 'emptyAnswered'],
        ['made-up-empty-refused', 'emptyRefused'],
        ['made-up-empty-in-path', 'emptyInPath'],
        ['made-up-empty-fhir', 'emptyFhir'],
        ['made-up-refused-400', 'refused400'],
        ['made-up-refused-404', 'refused404'],
        ['made-up-read-refused', 'readRefused'],
        ['made-up-read-refused-waits', 'readRefusedWaits'],
        ['made-up-thing-lost', 'thingLost'],
        ['made-up-handed-only', 'handedOnly'],
        ['made-up-handed-no-object', 'handedNoObject'],
        ['made-up-shows-no-list', 'showsNoList'],
        ['made-up-others-no-sentence', 'othersNoSentence'],
        ['made-up-other-by-path', 'otherByPath'],
        ['made-up-other-by-query', 'otherByQuery'],
        ['made-up-other-by-person', 'otherByPerson'],
        ['made-up-other-by-reference', 'otherByReference'],
        ['made-up-other-alone', 'otherAlone'],
      ),
      {
        workspaces: {
          'made-up-empty-answered': { shows: [drawn] },
          'made-up-empty-refused': { shows: [drawn] },
          'made-up-empty-in-path': { shows: [drawn] },
          'made-up-empty-fhir': { shows: [drawn] },
          'made-up-refused-400': { shows: [drawn] },
          'made-up-refused-404': { shows: [drawn] },
          'made-up-thing-lost': { handed: { thing: neverDrawn }, shows: [drawn, neverDrawn] },
          'made-up-handed-only': { handed: { thing: 'Made-up thing' } },
          'made-up-handed-no-object': { handed: 'Made-up thing', shows: [drawn] },
          'made-up-shows-no-list': { shows: drawn },
          'made-up-others-no-sentence': { otherPatients: '' },
          'made-up-other-by-path': { handed: { contact }, shows: [drawn] },
          'made-up-other-by-query': { handed: { contact }, shows: [drawn] },
          'made-up-other-by-person': { handed: { contact }, shows: [drawn] },
          'made-up-other-by-reference': { handed: { contact }, shows: [drawn] },
          'made-up-other-alone': { otherPatients: whoseRecords },
        },
      },
    ),
  /** One good panel, and a declaration for a panel the module does not have. */
  noSuchPanel: () =>
    copyHanded('no-such-panel', panels(['made-up-visits', 'visits']), {
      workspaces: { 'made-up-visit': { shows: [drawn] } },
    }),
  womensUndeclared: () => copyHanded('womens-undeclared', womensPieces, womens()),
  womensDeclared: () =>
    copyHanded('womens-declared', womensPieces, womens({ name: aWoman, because: whyThisPatient })),
  womensNoBecause: () => copyHanded('womens-no-because', womensPieces, womens({ name: aWoman })),
  womensNobody: () =>
    copyHanded(
      'womens-nobody',
      womensPieces,
      womens({ name: 'Made-up Nobody Has This Name', because: whyThisPatient }),
    ),
  /** The same pieces, on the chart of a made-up woman who has died. */
  deadDeclared: async () => {
    const { name } = await deadPatient();
    return copyHanded('dead-declared', womensPieces, womens({ name, because: whyADeadPatient }));
  },
  /** Two chart pages that declare no text, and a piece that is no chart page. */
  silentPages: () =>
    copyHanded(
      'silent-pages',
      {
        extensions: [
          ...chartPage(['made-up-first-entry', 'firstEntry'], 'made-up-first', [
            'made-up-first-page',
            'firstPage',
          ]),
          ...chartPage(['made-up-second-entry', 'secondEntry'], 'made-up-second', [
            'made-up-second-page',
            'secondPage',
          ]),
          { name: 'made-up-app-menu-link', slot: 'app-menu-slot', component: 'appMenuLink' },
        ],
      },
      undefined,
    ),
  /** One chart page, with one of its two texts not on it. */
  pageWithoutItsText: () =>
    copyHanded(
      'page-without-its-text',
      {
        extensions: chartPage(['made-up-first-entry', 'firstEntry'], 'made-up-first', [
          'made-up-first-page',
          'firstPage',
        ]),
      },
      { pieces: { 'made-up-first-page': { shows: ['Made-up first page', neverDrawn] } } },
    ),
} satisfies Record<string, (contact: Patient) => string | Promise<string>>;

type Copy = keyof typeof copies;

/** One run of the command for each copy, shared by the tests that look at it. */
const runs = new Map<Copy, Promise<HandedRun>>();
function theRunOf(what: Copy): Promise<HandedRun> {
  const there = runs.get(what);
  if (there !== undefined) return there;
  const started = patientOf(contactName).then(async (contact) =>
    checkHanded(await copies[what](contact)),
  );
  runs.set(what, started);
  return started;
}

// ---------------------------------------------------------------------------------------------
// What is asked of a run.
// ---------------------------------------------------------------------------------------------

function expectPart({ lines, said, ran }: HandedRun, result: 'passed' | 'RED'): void {
  for (const one of fiveParts) {
    expect(firstAt(lines, one, 'passed'), `${one}: passed\n${said}`).not.toBe(-1);
    expect(firstAt(lines, one, 'RED'), `${one}: never RED\n${said}`).toBe(-1);
  }
  const other = result === 'RED' ? 'passed' : 'RED';
  expect(firstAt(lines, inO3Part, result), `${inO3Part}: ${result}\n${said}`).not.toBe(-1);
  expect(firstAt(lines, inO3Part, other), `${inO3Part}: never ${other}\n${said}`).toBe(-1);
  expect(ran.code, `the exit code of check:module\n${said}`).toBe(result === 'RED' ? 1 : 0);
}

const expectState = (run: HandedRun, name: string, state: State): void => {
  expect(stateOf(run, name), `what the account says of ${name}\n${run.said}`).toBe(state);
};

/** The panel or page itself said, from O3, that it was on the screen. */
const expectDrawn = (run: HandedRun, name: string): void => {
  expect(handedTo(run, name), `${name} was on the screen in O3\n${run.said}`).toBeDefined();
};

/** The account has exactly this line. */
const expectLine = (run: HandedRun, line: string): void => {
  expect(inO3Lines(run), `the account's lines\n${run.said}`).toContain(line);
};

/** The one line that names it, which starts so. */
function lineOf(run: HandedRun, name: string, start: string): string {
  const [line, second] = linesNaming(run, name).map((one) => one.trim());
  expect(second, `one line names ${name}\n${run.said}`).toBeUndefined();
  expect(line ?? '(no line)', `the line of ${name}\n${run.said}`).toContain(start);
  expect(line?.startsWith(start), `the line of ${name} starts "${start}"\n${run.said}`).toBe(true);
  return line ?? '';
}

const openedPanel = (name: string, inBrackets: string): string =>
  `in O3: opened the workspace ${name} (${inBrackets})`;
const failedPanel = (name: string): string => `in O3: the workspace ${name}: failed, `;

/** The one address a piece asked for, with its query. */
function addressOf(run: HandedRun, piece: string): string {
  const asked = [...new Set(askedBy(run, piece).map((one) => `${one.method} ${one.address}`))];
  expect(asked, `${piece} asked for one address\n${run.said}`).toHaveLength(1);
  return asked[0] ?? '';
}

/** A panel that draws and fails: with the one reason, and the part RED. */
async function expectBadPanel(name: string, reason: string): Promise<string> {
  const run = await theRunOf('bad');
  expectDrawn(run, name);
  expectState(run, name, 'failed');
  const line = lineOf(run, name, `${failedPanel(name)}${reason}`);
  expectPart(run, 'RED');
  return line;
}

/** A panel that is opened. That the part then passes is a check of its own, for all of them. */
async function expectGoodPanel(name: string): Promise<HandedRun> {
  const run = await theRunOf('good');
  expectDrawn(run, name);
  expectState(run, name, 'opened');
  return run;
}

// ---------------------------------------------------------------------------------------------

test.describe('Amendment 4: a panel shows its subject', () => {
  test(
    'A4-2. a module whose every panel is handed what it needs and shows its subject passes',
    marks('a4-2-all-good', '@piece'),
    async () => {
      expectPart(await theRunOf('good'), 'passed');
    },
  );

  test(
    'A4-1. a panel that draws an empty form and reads nothing fails: nothing shows that it has its subject',
    marks('a4-1-empty-shell', '@piece'),
    async () => {
      await expectBadPanel('made-up-form', 'it drew, and nothing shows that it has its subject');
    },
  );

  test(
    'A4-2. the same panel, with a text it draws declared, is opened, and its line gives the text',
    marks('a4-2-shell-declared', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-form-declared');
      expectLine(
        run,
        openedPanel(
          'made-up-form-declared',
          `handed the patient only; it shows what the module declares: "${drawn}"`,
        ),
      );
    },
  );

  test(
    'A4-3. a panel is handed the open patient, and is opened when it reads that record; its line gives the call',
    marks('a4-3-handed-patient', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-visits');
      const { uuid } = await patientOf(namedPatient);
      expect(handedTo(run, 'made-up-visits'), `what it was handed\n${run.said}`).toEqual({
        patientUuid: uuid,
      });
      // It declares whose other records it reads, and read none: the line does not say it did.
      expectLine(
        run,
        openedPanel(
          'made-up-visits',
          `handed the patient only; it read the patient's record (${addressOf(run, 'made-up-visits')})`,
        ),
      );
    },
  );

  test(
    "A4-3. a panel with the patient's name on it is opened on that, before what it read is asked",
    marks('a4-3-name-shown', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-named');
      expectLine(
        run,
        openedPanel(
          'made-up-named',
          "handed the patient only; it shows the patient's name or identifier",
        ),
      );
    },
  );

  test(
    "A4-3. a panel that names the open patient in FHIR's way (subject=Patient/...) is opened, and read no other patient",
    marks('a4-3-fhir-reference', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const { uuid } = await patientOf(namedPatient);
      expectDrawn(run, 'made-up-fhir-reference');
      expect(
        askedBy(run, 'made-up-fhir-reference').map((one) => `${one.address} ${String(one.status)}`),
        `it read the open patient's record\n${run.said}`,
      ).toEqual([expect.stringMatching(new RegExp(`subject=Patient(/|%2F)${uuid}&.* 200$`))]);
      expectState(run, 'made-up-fhir-reference', 'opened');
      lineOf(
        run,
        'made-up-fhir-reference',
        "in O3: opened the workspace made-up-fhir-reference (handed the patient only; it read the patient's record (GET /ws/fhir2/R4/Observation?",
      );
    },
  );

  test(
    "A4-8. a call of O3's own that names the patient, on the same chart, does not show that the panel has its subject",
    marks('a4-8-o3-own-call', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const { uuid } = await patientOf(namedPatient);
      // O3 itself read the open patient on that chart, and was answered.
      const chart = new RegExp(`/patient/${uuid}/chart`);
      expect(
        run.calls.filter(
          (one) =>
            one.piece === '' &&
            one.status < 400 &&
            chart.test(one.from) &&
            new RegExp(`/(patient|person)/${uuid}\\b`, 'i').test(one.address),
        ),
        `O3 read the open patient's record on the chart itself\n${run.said}`,
      ).not.toEqual([]);
      expect(askedBy(run, 'made-up-form'), 'the panel read nothing').toEqual([]);
      expectState(run, 'made-up-form', 'failed');
    },
  );
});

test.describe('Amendment 4: an empty patient identifier', () => {
  const emptyStart = 'a call to the backend had an empty patient identifier: ';

  test(
    'A4-3. a panel whose call has an empty patient identifier fails, though the backend answers it with 200',
    marks('a4-3-empty-answered', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const name = 'made-up-empty-answered';
      expect(
        askedBy(run, name).map((one) => one.status),
        `the backend answered it\n${run.said}`,
      ).toEqual([200]);
      await expectBadPanel(name, `${emptyStart}${addressOf(run, name)}`);
    },
  );

  test(
    'A4-3. when the backend refuses such a call, the empty identifier is the reason given, and not the refusal',
    marks('a4-3-empty-refused', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const name = 'made-up-empty-refused';
      expect(
        askedBy(run, name).filter((one) => one.status < 400),
        `the backend refused it\n${run.said}`,
      ).toEqual([]);
      await expectBadPanel(name, `${emptyStart}${addressOf(run, name)}`);
    },
  );

  test(
    'A4-3. an identifier that is empty in the path of the address fails the panel too',
    marks('a4-3-empty-in-path', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const name = 'made-up-empty-in-path';
      await expectBadPanel(name, `${emptyStart}${addressOf(run, name)}`);
    },
  );

  test(
    'A4-3. so does one that is empty under a FHIR modifier (subject:Patient=)',
    marks('a4-3-empty-fhir', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const name = 'made-up-empty-fhir';
      await expectBadPanel(name, `${emptyStart}GET /ws/fhir2/R4/Observation?`);
      expect(askedBy(run, name).map((one) => one.status)).toEqual([200]);
    },
  );
});

test.describe('Amendment 4: a call that failed', () => {
  for (const [name, does] of [
    ['made-up-read-refused', 'draws its form'],
    ['made-up-read-refused-waits', 'goes on waiting'],
  ] as const) {
    test(
      `A4-2. when a panel's read of the open patient is refused, and it ${does}, the failed call is the reason given`,
      marks(`a4-2-${name}`, '@piece'),
      async () => {
        const run = await theRunOf('bad');
        expect(
          [...new Set(askedBy(run, name).map((one) => one.status))],
          `the backend refused it\n${run.said}`,
        ).toEqual([400]);
        expectState(run, name, 'failed');
        // The amendment, section 2: the first point that does not hold is the reason. A failed call
        // is of point 1; "nothing shows that it has its subject" is of point 4.
        const line = linesNaming(run, name).join('\n');
        expect(line, `the reason given for ${name}\n${run.said}`).toMatch(/\b400\b/);
        expect(line, `the reason given for ${name}`).not.toContain('nothing shows');
      },
    );
  }

  for (const status of [400, 404]) {
    test(
      `A4-2. a panel that shows its declared text fails when a call of its was answered ${String(status)}`,
      marks(`a4-2-refused-${String(status)}`, '@piece'),
      async () => {
        const run = await theRunOf('bad');
        const name = `made-up-refused-${String(status)}`;
        expectDrawn(run, name);
        expect(
          [...new Set(askedBy(run, name).map((one) => one.status))],
          `the backend refused it\n${run.said}`,
        ).toEqual([status]);
        expectState(run, name, 'failed');
      },
    );
  }
});

test.describe('Amendment 4: what the module declares it hands and shows', () => {
  test(
    'A4-4. a panel is handed what the module declares, beside the patient, and is opened when it shows it',
    marks('a4-4-handed-thing', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-thing');
      const { uuid } = await patientOf(namedPatient);
      expect(handedTo(run, 'made-up-thing'), `what it was handed\n${run.said}`).toEqual({
        patientUuid: uuid,
        thing: 'Made-up thing',
      });
      expectLine(
        run,
        openedPanel(
          'made-up-thing',
          `handed the patient and thing; it shows what the module declares: "Made-up thing", "${drawn}"`,
        ),
      );
    },
  );

  test(
    'A4-4. a panel that does not show one of its declared texts fails, though it reads the patient, and the line gives that text',
    marks('a4-4-text-missing', '@piece'),
    async () => {
      await expectBadPanel(
        'made-up-thing-lost',
        `it does not show what the module declares it shows: "${neverDrawn}"`,
      );
    },
  );

  test(
    'A4-5. a panel whose module says what it is handed, and not what it shows, fails, and the declaration is named',
    marks('a4-5-handed-no-shows', '@piece'),
    async () => {
      const run = await theRunOf('bad');
      const name = 'made-up-handed-only';
      expectPart(run, 'RED');
      expectState(run, name, 'failed');
      const line = lineOf(run, name, `${failedPanel(name)}o4Check.inO3.workspaces["${name}"] `);
      expect(line, 'it says which key is missing').toContain('shows');
    },
  );

  for (const [name, what, key] of [
    ['made-up-handed-no-object', '`handed` that is not an object', 'handed'],
    ['made-up-shows-no-list', '`shows` that is not a list', 'shows'],
    ['made-up-others-no-sentence', '`otherPatients` that is empty', 'otherPatients'],
  ] as const) {
    test(
      `A4-5. a declaration with a ${what} fails the panel, and is named`,
      marks(`a4-5-${name}`, '@piece'),
      async () => {
        const run = await theRunOf('bad');
        expectPart(run, 'RED');
        expectState(run, name, 'failed');
        const line = lineOf(run, name, `${failedPanel(name)}o4Check.inO3.workspaces["${name}"] `);
        expect(line, 'it says which key is wrong').toContain(key);
      },
    );
  }

  test(
    "A4-9. {patient} is handed as the open patient's identifier, and {patient.name} and {patient.identifier} are looked for as theirs",
    marks('a4-9-stand-ins', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-stand-ins');
      const { uuid, name, identifier } = await patientOf(namedPatient);
      expect(handedTo(run, 'made-up-stand-ins'), `what it was handed\n${run.said}`).toEqual({
        patientUuid: uuid,
        who: uuid,
        note: `A made-up note about ${name}`,
        number: identifier,
        amount: 500,
        within: { list: [uuid] },
      });
      expectLine(
        run,
        openedPanel(
          'made-up-stand-ins',
          `handed the patient and who, note, number, amount, within; it shows what the module declares: "${name}", "Number ${identifier}"`,
        ),
      );
    },
  );

  test(
    'A4-10. a declaration for a workspace the module does not have fails the part, and names it',
    marks('a4-10-no-such-workspace', '@piece'),
    async () => {
      const run = await theRunOf('noSuchPanel');
      expectPart(run, 'RED');
      expect(
        inO3Lines(run).filter((line) =>
          line.includes('failed, o4Check.inO3.workspaces names "made-up-visit", '),
        ),
        `the account names it\n${run.said}`,
      ).toHaveLength(1);
    },
  );
});

test.describe("Amendment 4: another patient's record", () => {
  for (const [name, how, call] of [
    ['made-up-other-by-path', 'by its address', '/ws/rest/v1/patient/<contact>'],
    ['made-up-other-by-query', 'by a query', '/ws/rest/v1/encounter'],
    ['made-up-other-by-person', 'as a person', '/ws/rest/v1/person/<contact>'],
    [
      'made-up-other-by-reference',
      "in FHIR's way, subject=Patient/...",
      '/ws/fhir2/R4/Observation',
    ],
  ] as const) {
    test(
      `A4-6. a panel that reads another patient's record (${how}) fails when the module does not say so`,
      marks(`a4-6-${name}`, '@piece'),
      async () => {
        const run = await theRunOf('bad');
        const { uuid } = await patientOf(contactName);
        expect(
          askedBy(run, name).filter((one) => one.address.includes(uuid) && one.status === 200),
          `it read the other patient's record\n${run.said}`,
        ).not.toEqual([]);
        const line = await expectBadPanel(
          name,
          `it read a record that is not the open patient's (GET ${call.replace('<contact>', uuid)}`,
        );
        expect(line).toContain('), and the module does not declare that it does');
        expect(line, 'it names the key to declare').toContain('otherPatients');
      },
    );
  }

  test(
    "A4-6. with the module's sentence declared the same panel is opened, and its line ends with the sentence",
    marks('a4-6-other-declared', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-other-declared');
      const { uuid } = await patientOf(contactName);
      expect(
        askedBy(run, 'made-up-other-declared').filter((one) => one.address.includes(uuid)),
        `it read the other patient's record\n${run.said}`,
      ).not.toEqual([]);
      expectLine(
        run,
        openedPanel(
          'made-up-other-declared',
          `handed the patient and contact; it shows what the module declares: "${drawn}"; it read other patients' records, as declared: ${whoseRecords}`,
        ),
      );
    },
  );

  test(
    "A4-6. another patient's record, declared, does not show that a panel has its own subject",
    marks('a4-6-other-alone', '@piece'),
    async () => {
      await expectBadPanel(
        'made-up-other-alone',
        'it drew, and nothing shows that it has its subject',
      );
    },
  );

  test(
    "A4-7. the logged-in user's own person is not another patient's record",
    marks('a4-7-own-person', '@piece'),
    async () => {
      const run = await expectGoodPanel('made-up-own-person');
      expect(
        askedBy(run, 'made-up-own-person').filter(
          (one) => one.address.startsWith('/ws/rest/v1/person/') && one.status === 200,
        ),
        `it read the user's own person\n${run.said}`,
      ).not.toEqual([]);
    },
  );
});

test.describe("Amendment 4: the module's own patient", () => {
  test(
    'A4-11. a piece hidden for the usual patient makes the part RED when the module names no patient',
    marks('a4-11-hidden', '@piece'),
    async () => {
      const run = await theRunOf('womensUndeclared');
      expectPart(run, 'RED');
      expect(['failed', 'not opened'], `made-up-for-women was not opened\n${run.said}`).toContain(
        stateOf(run, 'made-up-for-women'),
      );
      expectState(run, 'made-up-first-page', 'opened');
    },
  );

  test(
    'A4-11. the patient the module names is the one opened, everywhere, and the account gives the name and the rule',
    marks('a4-11-named-patient', '@piece'),
    async () => {
      const run = await theRunOf('womensDeclared');
      expectPart(run, 'passed');
      const { uuid } = await patientOf(aWoman);
      for (const name of womensNames) expectState(run, name, 'opened');
      for (const name of ['made-up-first-page', 'made-up-for-women', 'made-up-visits']) {
        expect(handedTo(run, name), `whose chart ${name} was on\n${run.said}`).toEqual({
          patientUuid: uuid,
        });
      }
      expectLine(
        run,
        `in O3: the patient whose chart is opened: ${aWoman}, because the module says: ${whyThisPatient}`,
      );
    },
  );

  test(
    "A4-11. the patient and the rule are the account's first line of the part",
    marks('a4-11-first-line', '@piece'),
    async () => {
      const run = await theRunOf('womensDeclared');
      expect(inO3Lines(run)[0] ?? '', `the first line of the part\n${run.said}`).toContain(
        whyThisPatient,
      );
    },
  );

  test(
    'A4-11. a patient who has died is found by the name the module gives, and their chart is opened',
    marks('a4-11-dead-patient', '@piece'),
    async () => {
      const { uuid, name } = await deadPatient();
      expect(await searchedFor(name), 'the search leaves out the dead unless asked').toEqual([]);
      const run = await theRunOf('deadDeclared');
      expectPart(run, 'passed');
      expectLine(
        run,
        `in O3: the patient whose chart is opened: ${name}, because the module says: ${whyADeadPatient}`,
      );
      for (const one of womensNames) expectState(run, one, 'opened');
      for (const one of ['made-up-first-page', 'made-up-for-women', 'made-up-visits']) {
        expect(handedTo(run, one), `whose chart ${one} was on\n${run.said}`).toEqual({
          patientUuid: uuid,
        });
      }
    },
  );

  for (const [what, copy] of [
    ['with no rule', 'womensNoBecause'],
    ['whom the test backend does not have', 'womensNobody'],
  ] as const) {
    test(
      `A4-11. a patient named ${what} stops the part, and nothing is opened`,
      marks(`a4-11-${copy}`, '@piece'),
      async () => {
        const run = await theRunOf(copy);
        expectPart(run, 'RED');
        const stopped = inO3Lines(run).filter((line) => line.startsWith('in O3: failed, '));
        expect(stopped, `one line says why\n${run.said}`).toHaveLength(1);
        expect(stopped[0]).toContain('o4Check.inO3.patient');
        for (const name of womensNames) expectState(run, name, 'not opened');
        expect(run.inO3, `no piece of it was opened in O3\n${run.said}`).toEqual([]);
      },
    );
  }
});

test.describe('Amendment 4: what a chart page shows', () => {
  test(
    'A4-12. a chart page that shows the text it declares is opened, and its line gives the text',
    marks('a4-12-page-shows', '@piece'),
    async () => {
      const run = await theRunOf('womensDeclared');
      expectPart(run, 'passed');
      for (const [name, text] of [
        ['made-up-first-page', 'Made-up first page'],
        ['made-up-for-women', 'Made-up, for women'],
      ] as const) {
        expectDrawn(run, name);
        expectLine(
          run,
          `in O3: opened the piece ${name} (it shows what the module declares: "${text}")`,
        );
      }
      expect(
        inO3Lines(run).filter((line) => /nothing (that )?says/.test(line)),
        `every chart page declares its text, so none is counted, and the menu entry needs none\n${run.said}`,
      ).toEqual([]);
    },
  );

  test(
    'A4-12. a chart page without one of the texts it declares fails, and the line gives that text',
    marks('a4-12-page-text-missing', '@piece'),
    async () => {
      const run = await theRunOf('pageWithoutItsText');
      expectDrawn(run, 'made-up-first-page');
      expectPart(run, 'RED');
      expectState(run, 'made-up-first-page', 'failed');
      lineOf(
        run,
        'made-up-first-page',
        `in O3: the piece made-up-first-page: failed, it does not show what the module declares it shows: "${neverDrawn}"`,
      );
    },
  );

  // Flipped by `aChartPageThatDeclaresNoText`, at the top of this file.
  test(
    `A4-12. a chart page that draws, and whose module declares no text it must show, is ${aChartPageThatDeclaresNoText}, and the account says why`,
    marks('a4-12-page-silent', '@piece'),
    async () => {
      const run = await theRunOf('silentPages');
      const pages = ['made-up-first-page', 'made-up-second-page'];
      for (const name of pages) expectDrawn(run, name);
      expectPart(run, aChartPageThatDeclaresNoText === 'opened' ? 'passed' : 'RED');
      for (const name of pages) expectState(run, name, aChartPageThatDeclaresNoText);
      if (aChartPageThatDeclaresNoText === 'failed') {
        for (const name of pages) {
          expect(linesNaming(run, name).filter(givesReason), run.said).not.toEqual([]);
        }
        return;
      }
      for (const name of pages) {
        expectLine(run, `in O3: opened the piece ${name} (drawn; nothing says it shows a record)`);
      }
      expect(inO3Lines(run).at(-1) ?? '', `the part's last line counts them\n${run.said}`).toMatch(
        /^in O3: 2 chart page(\(s\)|s) drawn with nothing that says a record is shown \(.+\)$/,
      );
      expect(inO3Lines(run).at(-1) ?? '', 'the counting line names no piece').not.toMatch(
        /made-up/,
      );
    },
  );

  test(
    'A4-12. a menu entry and a piece that is on no chart page are not asked for a text',
    marks('a4-12-not-a-page', '@piece'),
    async () => {
      const run = await theRunOf('silentPages');
      for (const name of ['made-up-first-entry', 'made-up-second-entry', 'made-up-app-menu-link']) {
        expectState(run, name, 'opened');
        expect(linesNaming(run, name).join('\n'), run.said).not.toContain('nothing says');
      }
    },
  );
});
