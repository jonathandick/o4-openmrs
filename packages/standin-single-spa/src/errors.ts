// Errors of a page or piece, in the form real single-spa gives them.
import type { Part } from './part.ts';

/**
 * A message about a mistake in how this package is called: the number real single-spa gives the
 * mistake, the same arguments in the same order, then O4's own words. (Real single-spa writes
 * "single-spa minified message #<n>" and a web address; the build checks that no built file
 * holds that text.) With no arguments the brackets are left out.
 */
export function describe(code: number, args: readonly string[], text: string): string {
  const given = args.length === 0 ? '' : ` (${args.join(', ')})`;
  return `single-spa stand-in error ${String(code)}${given}: ${text}`;
}

/** Whatever a part's own code rejected with, as the Error that is reported for it. */
function transform(original: unknown, part: Part, newStatus: Part['status']): Error {
  const prefix = `${part.kind} '${part.name}' died in status ${part.status}: `;
  let result: unknown;
  if (original instanceof Error) {
    try {
      original.message = prefix + original.message;
    } catch {
      // Some errors have a message that cannot be written to. Then it stays as it is.
    }
    result = original;
  } else {
    console.warn(
      describe(
        30,
        [part.status, part.name],
        `While ${part.status}, '${part.name}' rejected its lifecycle function promise with a non-Error. This will cause stack traces to not be accurate.`,
      ),
      part.status,
      part.name,
    );
    try {
      result = new Error(prefix + JSON.stringify(original));
    } catch {
      result = original;
    }
  }
  (result as { appOrParcelName?: string }).appOrParcelName = part.name;
  // The status is set after the message is made, so the message names the status it had before.
  part.status = newStatus;
  return result as Error;
}

/** The error is thrown later, outside whatever is running, so nothing else is cut short. */
export function handleError(original: unknown, part: Part, newStatus: Part['status']): void {
  const error = transform(original, part, newStatus);
  setTimeout(() => {
    throw error;
  });
}

/** The same, for a caller that wants the error to be thrown to it. */
export function transformError(original: unknown, part: Part, newStatus: Part['status']): Error {
  return transform(original, part, newStatus);
}
