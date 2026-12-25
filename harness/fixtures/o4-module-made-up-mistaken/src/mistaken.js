// Put into copies of the made-up pieces (o4-module-made-up-pieces) by
// e2e/o4-modules/support/amendment-3-mistaken.ts: pieces and side panels that the part "in O3"
// could mistake for something they are not. Most draw in O4 and are wrong in O3 without an error:
// empty, a title and nothing under it, or failing in one place only. Each names itself, and says
// when its data is on the screen, as the made-up pieces do. Synthetic content only.
/* global window, setInterval, clearInterval */
import React, { useEffect, useRef, useState } from 'react';
import {
  ConfigurableLink,
  getSyncLifecycle,
  launchWorkspace2,
  Workspace2,
} from '@openmrs/esm-framework';
import { patientOfAddress } from './clinical/chart-address.js';
import { anotherPatient, userNameOrFailInO3 } from './data/mistaken-reads.js';
import { inO3, patientName, sayDrawn, userName } from './data/reads.js';

const h = React.createElement;

const patientHere = () => patientOfAddress(window.location.pathname);

/**
 * One name read from the backend, shown, and said to be shown once it can be seen. `whose` gives
 * the patient whose name it is, when that is not the one it was handed.
 */
function Read({ piece, patientUuid, read = userName, whose }) {
  const [name, setName] = useState({ state: 'loading' });
  const shownAt = useRef(null);

  useEffect(() => {
    let here = true;
    const look = async () => {
      const uuid = whose === undefined ? patientUuid : await whose(patientUuid);
      return { state: 'read', uuid, text: await read(piece, uuid) };
    };
    look().then(
      (found) => {
        if (here) setName(found);
      },
      () => {
        if (here) setName({ state: 'failed' });
      },
    );
    return () => {
      here = false;
    };
  }, [piece, patientUuid, read, whose]);

  useEffect(() => {
    if (name.state !== 'read') return undefined;
    const timer = setInterval(() => {
      if (!shownAt.current?.checkVisibility()) return;
      clearInterval(timer);
      sayDrawn(piece, name.uuid).catch(() => undefined);
    }, 100);
    return () => {
      clearInterval(timer);
    };
  }, [name, piece]);

  return h(
    'span',
    { ref: shownAt, 'data-made-up-read': piece, 'data-made-up-state': name.state },
    name.state === 'read' ? name.text : `the name: ${name.state}`,
  );
}

const forO3 = (component, featureName) =>
  getSyncLifecycle(component, { featureName, moduleName: '@o4-fixtures/made-up-pieces' });

/** A line of words with one name in it. */
const line = (piece, more = {}) =>
  function MadeUpLine({ patientUuid = patientHere() }) {
    return h('p', null, 'Made-up line ', h(Read, { piece, patientUuid, ...more }));
  };

/** The same in O4; in O3 nothing at all, and no error. */
const emptyInO3 = (piece, more) => {
  const Line = line(piece, more);
  return function MadeUpEmptyInO3(props) {
    return inO3() ? null : h(Line, props);
  };
};

/** A side panel; `emptyIn3`: in O3 its title bar, and nothing under it. */
const sidePanel = (piece, { emptyIn3 = false } = {}) =>
  function MadeUpSidePanel({ groupProps }) {
    const patientUuid = groupProps?.patientUuid ?? patientHere();
    return h(
      Workspace2,
      { title: `Made-up side panel, ${piece}` },
      emptyIn3 && inO3() ? null : h('p', null, h(Read, { piece, patientUuid, read: patientName })),
    );
  };

// The copy whose wrong pieces are all only empty in O3.

/** The entry in the chart's menu; the pieces behind it are in the entry's own slot. */
export const wideEntry = forO3(function MadeUpWideEntry({ basePath }) {
  return h(
    ConfigurableLink,
    { to: `${basePath}/made-up-wide`, className: 'cds--side-nav__link' },
    h('span', null, 'Made-up wide ', h(Read, { piece: 'made-up-wide-entry' })),
  );
}, 'made-up-wide-entry');

/** The good piece behind it, with a button for each side panel (the module's own scenario). */
export const wideRecord = forO3(function MadeUpWideRecord({ patientUuid = patientHere() }) {
  const panels = ['made-up-title-only-first', 'made-up-good-panel', 'made-up-title-only-after'];
  return h(
    'section',
    null,
    h('h2', null, 'Made-up wide'),
    h('p', null, h(Read, { piece: 'made-up-wide-record', patientUuid, read: patientName })),
    panels.map((panel) =>
      h(
        'button',
        { key: panel, type: 'button', onClick: () => void launchWorkspace2(panel) },
        `Open ${panel}`,
      ),
    ),
  );
}, 'made-up-wide-record');

export const emptyRecord = forO3(
  emptyInO3('made-up-empty-record', { read: patientName }),
  'made-up-empty-record',
);
export const emptyLink = forO3(emptyInO3('made-up-empty-link'), 'made-up-empty-link');
export const otherPatientRecord = forO3(
  line('made-up-other-patient-record', { read: patientName, whose: anotherPatient }),
  'made-up-other-patient-record',
);
export const titleOnlyFirst = forO3(
  sidePanel('made-up-title-only-first', { emptyIn3: true }),
  'made-up-title-only-first',
);
export const goodPanel = forO3(sidePanel('made-up-good-panel'), 'made-up-good-panel');
export const titleOnlyAfter = forO3(
  sidePanel('made-up-title-only-after', { emptyIn3: true }),
  'made-up-title-only-after',
);

/** A piece of the top bar that throws on O3's home page and draws on every other page. */
export const topBarPiece = forO3(function MadeUpTopBarPiece() {
  if (inO3() && /\/home(\/|$)/.test(window.location.pathname)) {
    throw new Error(
      'made to fail by the check: made-up-top-bar-piece throws on the home page of O3',
    );
  }
  return h('span', null, h(Read, { piece: 'made-up-top-bar-piece' }));
}, 'made-up-top-bar-piece');

/** An app menu entry whose data cannot be read in O3. */
export const linkNoData = forO3(
  line('made-up-link-no-data', { read: userNameOrFailInO3 }),
  'made-up-link-no-data',
);
/** Two pieces, the first one's name the start of the second one's. */
export const part = forO3(line('made-up-part'), 'made-up-part');
export const partTwo = forO3(line('made-up-part-two'), 'made-up-part-two');
/** A good app menu entry, beside something that is not opened. */
export const goodLink = forO3(line('made-up-good-link'), 'made-up-good-link');
/** A side panel that is good wherever O3 has a window for it. */
export const lonePanel = forO3(sidePanel('made-up-lone-panel'), 'made-up-lone-panel');
