// B1 and B3: the page-wide values O3's framework and modules read, and the page's base address.
//
// Each value is set once and cannot be written afterwards. The names and values are O3's: twelve
// framework packages and most modules read them.
import { missingSettings, withTrailingSlash } from '../logic/settings.ts';
import type { StartContext } from '../start.ts';

function fixed(name: string, value: unknown): void {
  Object.defineProperty(window, name, { value, writable: false, configurable: false });
}

/** Copies the text inside an element to the clipboard (used by the error page's copy button). */
function copyText(source: HTMLElement): void {
  navigator.clipboard.writeText(source.textContent).catch((error: unknown) => {
    console.error('The text could not be copied', error);
  });
}

/** B1 */
export function setPageValues(context: StartContext): void {
  const { apiUrl, spaPath, env } = context.settings;
  const problems = missingSettings(context.settings);
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    throw new Error(
      'One or more required settings of the application are missing and it cannot be shown. See the browser console for details.',
    );
  }
  fixed('openmrsBase', apiUrl);
  fixed('spaBase', spaPath);
  fixed('spaEnv', env || 'production');
  fixed('spaVersion', process.env['BUILD_VERSION'] ?? 'local');
  const base = withTrailingSlash(spaPath);
  fixed('getOpenmrsSpaBase', () => base);
  fixed('copyText', copyText);
}

/** B3: addresses that do not start with a slash are read from the app's address. */
export function setBaseAddress(): void {
  const element = document.createElement('base');
  element.href = window.getOpenmrsSpaBase();
  document.head.appendChild(element);
}
