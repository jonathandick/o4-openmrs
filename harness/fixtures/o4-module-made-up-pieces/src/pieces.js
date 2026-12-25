// The made-up pieces. Each reads one name through the data folder and shows it; once the name is
// on the screen, and not before, it says so to the backend (`sayDrawn`). A twin draws in O4 and
// fails in O3: it throws, or its call is to an address that is not there.
/* global window, setInterval, clearInterval */
import React, { useEffect, useRef, useState } from 'react';
import { ConfigurableLink, launchWorkspace2, Workspace2 } from '@openmrs/esm-framework';
import { inO3, nameOrFailInO3, patientName, sayDrawn, userName } from './data/reads.js';

const h = React.createElement;

/** The patient whose chart the address is of. */
const patientOfAddress = () => /\/patient\/([^/]+)\/chart/.exec(window.location.pathname)?.[1];

/** One name read from the backend, shown, and said to be shown once it can be seen. */
function Read({ piece, patientUuid, read }) {
  const [name, setName] = useState({ state: 'loading' });
  const shownAt = useRef(null);

  useEffect(() => {
    let here = true;
    read(piece, patientUuid).then(
      (text) => {
        if (here) setName({ state: 'read', text });
      },
      () => {
        if (here) setName({ state: 'failed' });
      },
    );
    return () => {
      here = false;
    };
  }, [piece, patientUuid, read]);

  useEffect(() => {
    if (name.state !== 'read') return undefined;
    const timer = setInterval(() => {
      if (!shownAt.current?.checkVisibility()) return;
      clearInterval(timer);
      sayDrawn(piece, patientUuid).catch(() => undefined);
    }, 100);
    return () => {
      clearInterval(timer);
    };
  }, [name, piece, patientUuid]);

  return h(
    'span',
    { ref: shownAt, 'data-made-up-read': piece, 'data-made-up-state': name.state },
    name.state === 'read' ? name.text : `the name: ${name.state}`,
  );
}

function throwInO3(piece) {
  if (inO3()) throw new Error(`made to fail by the check: ${piece} throws in O3`);
}

/** An entry in the chart's own menu. The page behind it is another piece, in the entry's slot. */
const chartEntry = (piece, path, words) =>
  function MadeUpChartEntry({ basePath }) {
    return h(
      ConfigurableLink,
      {
        to: `${basePath}/${path}`,
        className: 'cds--side-nav__link',
        'data-made-up-entry': piece,
      },
      h(
        'span',
        null,
        words,
        ' ',
        h(Read, { piece, patientUuid: patientOfAddress(), read: patientName }),
      ),
    );
  };

/** The page behind an entry of the chart's menu, with a button for each side panel it is given. */
const chartRecord = (piece, words, { read = patientName, throws = false, panels = [] } = {}) =>
  function MadeUpChartRecord({ patientUuid = patientOfAddress() }) {
    if (throws) throwInO3(piece);
    return h(
      'section',
      { 'data-made-up-record': piece },
      h('h2', null, words),
      h('p', null, h(Read, { piece, patientUuid, read })),
      panels.map((panel) =>
        h(
          'button',
          { key: panel, type: 'button', onClick: () => void launchWorkspace2(panel) },
          `Open ${panel}`,
        ),
      ),
    );
  };

/** A side panel (O3's word: workspace) of the patient's chart. */
const sidePanel = (piece, { read = patientName, throws = false } = {}) =>
  function MadeUpSidePanel({ groupProps }) {
    if (throws) throwInO3(piece);
    const patientUuid = groupProps?.patientUuid ?? patientOfAddress();
    return h(
      Workspace2,
      { title: 'Made-up side panel' },
      h('p', { 'data-made-up-panel': piece }, h(Read, { piece, patientUuid, read })),
    );
  };

/** A link in the app menu (the squares at the end of the top bar), to the module's own page. */
const appMenuLink = (piece, { throws = false } = {}) =>
  function MadeUpAppMenuLink() {
    if (throws) throwInO3(piece);
    return h(
      ConfigurableLink,
      { to: '${openmrsSpaBase}/made-up-pieces', 'data-made-up-link': piece },
      'Made-up pieces ',
      h(Read, { piece, read: userName }),
    );
  };

export const ChartEntry = chartEntry('made-up-chart-entry', 'made-up-record', 'Made-up record');
export const ChartRecord = chartRecord('made-up-chart-record', 'Made-up record');
export const ChartEntryThrows = chartEntry(
  'made-up-chart-entry-1',
  'made-up-throws',
  'Made-up one',
);
export const ChartRecordThrows = chartRecord('made-up-chart-record-throws', 'Made-up one', {
  throws: true,
});
export const ChartEntryNoData = chartEntry(
  'made-up-chart-entry-2',
  'made-up-no-data',
  'Made-up two',
);
export const ChartRecordNoData = chartRecord('made-up-chart-record-no-data', 'Made-up two', {
  read: nameOrFailInO3,
});

export const ChartRecordWithPanel = chartRecord('made-up-chart-record', 'Made-up record', {
  panels: ['made-up-panel'],
});
export const Panel = sidePanel('made-up-panel');
export const ChartRecordWithFailingPanels = chartRecord('made-up-chart-record', 'Made-up record', {
  panels: ['made-up-panel-throws', 'made-up-panel-no-data'],
});
export const PanelThrows = sidePanel('made-up-panel-throws', { throws: true });
export const PanelNoData = sidePanel('made-up-panel-no-data', { read: nameOrFailInO3 });

export const AppMenuLink = appMenuLink('made-up-app-menu-link');
export const AppMenuLinkThrows = appMenuLink('made-up-app-menu-link-throws', { throws: true });

/** The module's own page, at `made-up-pieces`, and one at an address with a changing part. */
export function OwnPage() {
  return h(
    'main',
    { className: 'omrs-main-content', 'data-made-up-own-page': '' },
    h('h1', null, 'Made-up pieces'),
    h('p', null, h(Read, { piece: 'made-up-own-page', read: userName })),
  );
}

/** A piece for a place no page of O3 has. */
export function NowherePiece() {
  return h('p', null, h(Read, { piece: 'made-up-nowhere-piece', read: userName }));
}

/** An entry in the help menu. */
export function HelpEntry() {
  return h('p', null, 'Made-up help ', h(Read, { piece: 'made-up-help-entry', read: userName }));
}
