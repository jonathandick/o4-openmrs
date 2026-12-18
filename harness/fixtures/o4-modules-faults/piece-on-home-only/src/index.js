// Check fixture: planted fault 5 of specs/o4-modules.md, "the piece is registered on the home
// page only, so the entry is missing on a patient's chart" (as reworded on 17 Dec 2026). See
// harness/fixtures/README.md, "Fixtures for the O4 modules checks".
//
// Written from the spec's interface, not from the made-up module: it has the made-up module's
// screen address and the page marks the checks look for, and its help-menu entry draws itself
// only when the address is the home page's. Everything else is as a module must be.
/* global window */
import React from 'react';
import { getSyncLifecycle } from '@openmrs/esm-framework';

const moduleName = '@o4-fixtures/made-up-module-piece-on-home-only';
const options = { featureName: 'made-up-module-piece-on-home-only', moduleName };
const h = React.createElement;

export function importTranslation(file) {
  if (file === './en.json') return import('../translations/en.json');
  return Promise.reject(new Error(`${moduleName} has no translation file ${file}`));
}

function FaultyScreen() {
  return h('div', { 'data-made-up-module-screen': '' }, h('h1', null, 'Made-up module'));
}

/** THE FAULT: the entry is drawn on the home page only. */
function FaultyHelpEntry() {
  if (!/\/home(\/|$)/.test(window.location.pathname)) return null;
  return h(
    'a',
    { href: `${window.getOpenmrsSpaBase()}made-up-module`, 'data-made-up-module-help-entry': '' },
    'Made-up module',
  );
}

export const faultyScreen = FaultyScreen;
export const faultyHelpEntry = getSyncLifecycle(FaultyHelpEntry, options);
