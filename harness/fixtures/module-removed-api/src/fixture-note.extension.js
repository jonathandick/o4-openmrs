// Check fixture: the one extension of this module, a button shown in the top bar.
// A mention of launchWorkspace in a comment or a text string is not a call.
import { launchWorkspace } from '@openmrs/esm-framework';
import React from 'react';

function open() {
  launchWorkspace('o4-fixture-workspace');
  return 'opened';
}

export default function FixtureNote() {
  return React.createElement(
    'button',
    { type: 'button', title: 'This button never calls launchWorkspace', onClick: open },
    'O4 fixture module',
  );
}
