// Pages, and one help menu entry, for copies of the made-up module (checks 52f, 52g and 53g to 53i
// of e2e/o4-modules). Each page is the made-up module's own screen with one thing added. Once a
// line of that screen can be seen, and not before, the page tells the backend which words are on
// it: a check so knows what stood on the screen in O3 without taking the command's word for it.
// Synthetic content only.
/* global document, setInterval, clearInterval */
import React, { Suspense, useEffect, useState } from 'react';
import { useConfig } from '@openmrs/esm-framework';
import { askForWhatIsNotThere, inO3, sayOnTheScreen } from './data/seen-in-o3.js';
import { MadeUpHelpEntry } from './help-entry.js';
import { MadeUpScreen } from './screen.js';

const h = React.createElement;

const user = '[data-made-up-module-user]';
const setting = '[data-made-up-module-setting]';
const title = '[data-made-up-module-screen] h1';

/** The made-up module's screen; says the words of one of its lines, and again if they change. */
function Screen({ line, children }) {
  useEffect(() => {
    let said;
    const timer = setInterval(() => {
      const there = document.querySelector(line);
      if (!there?.checkVisibility() || there.innerText === said) return;
      said = there.innerText;
      sayOnTheScreen(said).catch(() => undefined);
    }, 50);
    return () => {
      clearInterval(timer);
    };
  }, [line]);
  return h(React.Fragment, null, h(MadeUpScreen), children);
}

/** 53g. Draws well; in O3, one call it makes is answered 404, and it says so quietly. */
export function PageWithOneFailedCall() {
  const [answer, setAnswer] = useState('not asked');
  useEffect(() => {
    if (!inO3()) return;
    askForWhatIsNotThere().then(
      () => setAnswer('there'),
      () => setAnswer('not there'),
    );
  }, []);
  return h(Screen, { line: user }, h('p', null, `One more made-up thing: ${answer}`));
}

/** 53h. The made-up module's help menu entry; in O3 it throws. */
export function HelpEntryThrowsInO3() {
  if (inO3()) throw new Error('made to fail by the check: this help menu entry throws in O3');
  return h(MadeUpHelpEntry);
}

/**
 * 53i. Draws well; in O3, while it is on the screen, O3's error words stand in a box at the end of
 * the page's body, outside the place O3 gave this page. The box stands in for another module's.
 */
export function PageBesideErrorWords() {
  useEffect(() => {
    if (!inO3()) return undefined;
    const box = document.createElement('div');
    box.textContent = 'An error has occurred. Please try reloading the page.';
    box.style.cssText =
      'position:fixed;right:1rem;bottom:1rem;padding:1rem;background:#fff;border:1px solid #000';
    document.body.append(box);
    return () => {
      box.remove();
    };
  }, []);
  return h(Screen, { line: user });
}

function OnlyWithTheSitesValue() {
  const { madeUpSetting } = useConfig();
  if (madeUpSetting === 'the made-up setting as shipped') return null;
  return h(Screen, { line: setting });
}

/** 52f. Draws nothing at all until a site gives the module's setting a value of its own. */
export function PageNeedsTheSitesValue() {
  return h(Suspense, { fallback: null }, h(OnlyWithTheSitesValue));
}

/** 52g. The made-up module's screen as it is; it says the words of its heading. */
export function PageSaysItsTitle() {
  return h(Screen, { line: title });
}
