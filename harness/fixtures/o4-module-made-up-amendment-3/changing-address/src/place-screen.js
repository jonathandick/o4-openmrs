// The made-up module's second screen, for scenario 45 of amendment 3 (specs/o4-modules.md): a page
// at an address with a changing part, `made-up-module/places/:place`. It uses react-router's own
// functions, as rule 2 allows: it reads the changing part and links to another such address. It
// draws no router of its own. Synthetic content only.
import React from 'react';
import { Link, useParams } from 'react-router-dom';

const h = React.createElement;

export function MadeUpPlaceScreen() {
  const { place } = useParams();
  return h(
    'main',
    {
      'data-made-up-module-place': place,
      className: 'omrs-main-content',
      style: { padding: '1rem 2rem' },
    },
    h('h1', null, 'Made-up place'),
    h('p', null, `The changing part of the address: ${String(place)}`),
    h(
      Link,
      { 'data-made-up-module-place-link': '', to: '/made-up-module/places/second-place' },
      'Go to the second place',
    ),
  );
}
