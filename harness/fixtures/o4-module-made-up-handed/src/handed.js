// Put into copies of the made-up pieces (o4-module-made-up-pieces) by
// e2e/o4-modules/support/amendment-4.ts, for the checks of docs/design/modules-in-o3-amendment-4.md:
// side panels that need what they are handed, and chart pages that show a text or do not. Each
// says when it is on the screen and what it was handed. A panel draws even when a call of its is
// refused, so that only what the part "in O3" sees tells a good one from a bad one. Synthetic
// content only.
/* global window, setInterval, clearInterval */
import React, { useEffect, useRef, useState } from 'react';
import {
  ConfigurableLink,
  getSyncLifecycle,
  launchWorkspace2,
  Workspace2,
} from '@openmrs/esm-framework';
import { patientOfAddress } from './clinical/chart-address.js';
import {
  ask,
  askAndDrawAnyway,
  nameOf,
  ownPerson,
  sayDrawnHanded,
  sexOf,
} from './data/handed-reads.js';
import { inO3 } from './data/reads.js';

const h = React.createElement;

const patientHere = () => patientOfAddress(window.location.pathname);

const forO3 = (component, featureName) =>
  getSyncLifecycle(component, { featureName, moduleName: '@o4-fixtures/made-up-pieces' });

/**
 * Finds what the piece reads, draws it, and says so once it can be seen. `handed` is JSON text.
 * What `draw` gives as null is a piece that hides itself.
 */
function Drawn({ piece, handed, find, draw }) {
  const [now, setNow] = useState({ state: 'loading' });
  const shownAt = useRef(null);

  useEffect(() => {
    let here = true;
    Promise.resolve(find?.(piece, JSON.parse(handed))).then(
      (found) => {
        if (here) setNow({ state: 'read', found });
      },
      () => {
        if (here) setNow({ state: 'failed' });
      },
    );
    return () => {
      here = false;
    };
  }, [piece, handed, find]);

  useEffect(() => {
    if (now.state !== 'read') return undefined;
    const timer = setInterval(() => {
      if (!shownAt.current?.checkVisibility()) return;
      clearInterval(timer);
      void sayDrawnHanded(piece, handed);
    }, 100);
    return () => {
      clearInterval(timer);
    };
  }, [now, piece, handed]);

  const drawn = now.state === 'read' ? draw(JSON.parse(handed), now.found) : 'Made-up: waiting';
  if (drawn === null) return null;
  return h(
    'div',
    { ref: shownAt, 'data-made-up-read': piece, 'data-made-up-state': now.state },
    drawn,
  );
}

// ---------------------------------------------------------------------------------------------
// Side panels (O3's word: workspace) of the patient's chart.
// ---------------------------------------------------------------------------------------------

const panel = (piece, { find, draw }) =>
  forO3(function MadeUpHandedPanel({ workspaceProps }) {
    return h(
      Workspace2,
      { title: 'Made-up side panel' },
      h(Drawn, { piece, handed: JSON.stringify(workspaceProps ?? {}), find, draw }),
    );
  }, piece);

/** A form's empty shell: words and a field, and nothing of the patient or of what it was handed. */
const drawForm = () =>
  h('label', null, 'Made-up amount', ' ', h('input', { type: 'text', name: 'made-up-amount' }));

const visitsOf = (piece, { patientUuid }) =>
  ask(piece, `/ws/rest/v1/visit?patient=${patientUuid}&includeInactive=false&v=custom:(uuid)`);

export const form = panel('made-up-form', { draw: drawForm });
export const formDeclared = panel('made-up-form-declared', { draw: drawForm });

export const visits = panel('made-up-visits', { find: visitsOf, draw: drawForm });

/** The patient's name, on the panel. */
export const named = panel('made-up-named', {
  find: (piece, { patientUuid }) => nameOf(piece, patientUuid),
  draw: (_handed, name) => h('p', null, `Made-up record of ${name}`),
});

/** The thing it is handed, and in the twin a form that has lost it. Both read the patient. */
export const thing = panel('made-up-thing', {
  find: visitsOf,
  draw: (handed) => h('div', null, h('p', null, String(handed.thing)), drawForm()),
});
export const thingLost = panel('made-up-thing-lost', { find: visitsOf, draw: drawForm });

/** What is handed with stand-ins in it, drawn. It reads nothing. */
export const standIns = panel('made-up-stand-ins', {
  draw: (handed) =>
    h('div', null, h('p', null, String(handed.note)), h('p', null, `Number ${handed.number}`)),
});

/** Good in itself, for the checks of a declaration that is wrong. */
export const handedOnly = panel('made-up-handed-only', { find: visitsOf, draw: drawForm });
export const handedNoObject = panel('made-up-handed-no-object', { find: visitsOf, draw: drawForm });
export const showsNoList = panel('made-up-shows-no-list', { find: visitsOf, draw: drawForm });
export const othersNoSentence = panel('made-up-others-no-sentence', {
  find: visitsOf,
  draw: drawForm,
});

/** They take the patient from a name nobody hands them, so their call has an empty identifier. */
const patientLost = (address) => (piece, handed) =>
  askAndDrawAnyway(piece, address(handed.patient ?? ''));
export const emptyAnswered = panel('made-up-empty-answered', {
  find: patientLost((id) => `/ws/rest/v1/encounter?patient=${id}&v=custom:(uuid)`),
  draw: drawForm,
});
export const emptyRefused = panel('made-up-empty-refused', {
  find: patientLost((id) => `/ws/rest/v1/visit?patient=${id}&v=custom:(uuid)`),
  draw: drawForm,
});
export const emptyInPath = panel('made-up-empty-in-path', {
  find: patientLost((id) => `/ws/rest/v1/patient/${id}?v=custom:(uuid)`),
  draw: drawForm,
});
export const emptyFhir = panel('made-up-empty-fhir', {
  find: patientLost((id) => `/ws/fhir2/R4/Observation?subject:Patient=${id}&_count=1`),
  draw: drawForm,
});

/** Its words are on the panel, and its call, which names no patient, is refused with 400 or 404. */
export const refused400 = panel('made-up-refused-400', {
  find: (piece) => askAndDrawAnyway(piece, '/ws/fhir2/R4/Observation?made-up-nothing-knows=yes'),
  draw: drawForm,
});
export const refused404 = panel('made-up-refused-404', {
  find: (piece) => askAndDrawAnyway(piece, '/ws/rest/v1/madeupthingthatisnotthere'),
  draw: drawForm,
});

/**
 * Its read of the open patient is refused, and it declares no text. The first draws its form all the
 * same; the second goes on saying that it waits.
 */
const refusedRead = ({ patientUuid }) =>
  `/ws/fhir2/R4/Observation?subject=Patient/${patientUuid}&made-up-nothing-knows=yes`;
export const readRefused = panel('made-up-read-refused', {
  find: (piece, handed) => askAndDrawAnyway(piece, refusedRead(handed)),
  draw: drawForm,
});
export const readRefusedWaits = panel('made-up-read-refused-waits', {
  find: (piece, handed) => ask(piece, refusedRead(handed)),
  draw: drawForm,
});

/** The open patient by FHIR's way of naming one: the kind of record, then the identifier. */
export const fhirReference = panel('made-up-fhir-reference', {
  find: (piece, { patientUuid }) =>
    ask(piece, `/ws/fhir2/R4/Observation?subject=Patient/${patientUuid}&_count=1`),
  draw: drawForm,
});

/** Another patient's record, whose identifier it is handed as `contact`, beside the open one's. */
const alsoReads = (address) => async (piece, handed) => {
  await visitsOf(piece, handed);
  return ask(piece, address(handed.contact));
};
const byPath = (id) => `/ws/rest/v1/patient/${id}?v=custom:(uuid)`;
const byQuery = (id) => `/ws/rest/v1/encounter?patient=${id}&v=custom:(uuid)`;
const byReference = (id) => `/ws/fhir2/R4/Observation?subject=Patient/${id}&_count=1`;
const byPerson = (id) => `/ws/rest/v1/person/${id}?v=custom:(uuid)`;
export const otherByPath = panel('made-up-other-by-path', {
  find: alsoReads(byPath),
  draw: drawForm,
});
export const otherByQuery = panel('made-up-other-by-query', {
  find: alsoReads(byQuery),
  draw: drawForm,
});
export const otherByPerson = panel('made-up-other-by-person', {
  find: alsoReads(byPerson),
  draw: drawForm,
});
export const otherByReference = panel('made-up-other-by-reference', {
  find: alsoReads(byReference),
  draw: drawForm,
});
export const otherDeclared = panel('made-up-other-declared', {
  find: alsoReads(byPath),
  draw: drawForm,
});
/** Declared too, and all it reads: nothing of it is about the open patient. */
export const otherAlone = panel('made-up-other-alone', {
  find: async (piece) => {
    const { results } = await ask(piece, '/ws/rest/v1/patient?q=1000&v=custom:(uuid)');
    const other = results.find((one) => one.uuid !== patientHere());
    return ask(piece, byPath(other.uuid));
  },
  draw: drawForm,
});

/** The logged-in user's own person, which is no patient's record. */
export const ownPersonPanel = panel('made-up-own-person', { find: ownPerson, draw: drawForm });

// ---------------------------------------------------------------------------------------------
// Chart pages: an entry of the chart's menu, and the piece in the entry's own slot.
// ---------------------------------------------------------------------------------------------

const entry = (piece, path, words) =>
  forO3(function MadeUpHandedEntry({ basePath }) {
    return h(
      ConfigurableLink,
      { to: `${basePath}/${path}`, className: 'cds--side-nav__link' },
      h(Drawn, { piece, handed: '{}', draw: () => words }),
    );
  }, piece);

const onChart = (piece, { find, draw }) =>
  forO3(function MadeUpHandedChartPage({ patientUuid = patientHere() }) {
    return h(Drawn, { piece, handed: JSON.stringify({ patientUuid }), find, draw });
  }, piece);

const page = (words, panels = []) =>
  function drawPage({ patientUuid }) {
    return h(
      'section',
      null,
      h('h2', null, words),
      panels.map((name) =>
        h(
          'button',
          {
            key: name,
            type: 'button',
            onClick: () => void launchWorkspace2(name, { patientUuid }),
          },
          `Open ${name}`,
        ),
      ),
    );
  };

export const firstEntry = entry('made-up-first-entry', 'made-up-first', 'Made-up first');
export const firstPage = onChart('made-up-first-page', {
  find: visitsOf,
  draw: page('Made-up first page'),
});
export const secondEntry = entry('made-up-second-entry', 'made-up-second', 'Made-up second');
export const secondPage = onChart('made-up-second-page', {
  find: visitsOf,
  draw: page('Made-up second page'),
});

/** A page with a side panel behind it, and beside it a piece that O3 shows on a woman's chart only. */
export const visitsPage = onChart('made-up-first-page', {
  find: visitsOf,
  draw: page('Made-up first page', ['made-up-visits']),
});
export const forWomen = onChart('made-up-for-women', {
  find: (piece, { patientUuid }) => sexOf(piece, patientUuid),
  draw: (_handed, sex) => (inO3() && sex !== 'F' ? null : h('p', null, 'Made-up, for women')),
});
