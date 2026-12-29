// A page put into a copy of the made-up module by the checks of the part "the scenarios in O3". It
// draws a heading in both apps, so the part "in O3" opens it and finds nothing wrong, and one line
// in O4 alone: a fault only the module's own scenario sees, and only inside O3. The two apps are
// told apart as the copy of scenario 53 does it (single-spa's function on the page).
/* global window */
import React from 'react';

const h = React.createElement;

export function DrawsLessInO3() {
  const inO3 = 'singleSpaNavigate' in window;
  return h(
    'main',
    { className: 'omrs-main-content' },
    h('h1', null, 'Made-up page that draws less in O3'),
    inO3 ? null : h('p', null, 'Made-up line of the page'),
  );
}
