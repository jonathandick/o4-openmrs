// The made-up module's page for scenarios 53 and 54 of amendment 3 (specs/o4-modules.md): in O4 it
// draws the made-up module's own screen, and in O3 it throws. It tells the two apart by a function
// the page-switching library single-spa puts on the page: O3 has it and O4, which took that
// library out, does not (both looked at running, 24 Dec 2026). Synthetic content only.
/* global window */
import React from 'react';
import { MadeUpScreen } from './screen.js';

export function MadeUpScreenFailsInO3() {
  if ('singleSpaNavigate' in window) {
    throw new Error('made to fail by the check: this page fails in O3');
  }
  return React.createElement(MadeUpScreen);
}
