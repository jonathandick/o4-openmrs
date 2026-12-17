// B23 and B24: the two steps that run in every case, whether start-up worked or not.
import { fireOpenmrsEvent } from '@openmrs/esm-framework/src/internal';
import { renderErrorPage } from '../pages/error-page.ts';
import type { StartContext } from '../start.ts';

/** Whatever a step threw, as an error with a message the page can show. */
export function asError(thrown: unknown): Error {
  if (thrown instanceof Error) return thrown;
  return new Error(typeof thrown === 'string' ? thrown : JSON.stringify(thrown));
}

/** The id of the spinner the page is drawn with. */
export const spinnerId = 'o4-spinner';

/**
 * B23: if any step failed, says so in the console and shows the error page. In every case,
 * removes the spinner.
 */
export function finishStart(context: StartContext): void {
  try {
    if (context.error !== undefined) {
      console.error(context.error);
      renderErrorPage(asError(context.error));
    }
  } finally {
    document.getElementById(spinnerId)?.remove();
  }
}

/** B24: announces "started" to the framework, without waiting for the ones that listen. */
export function announceStarted(): void {
  fireOpenmrsEvent('started');
}
