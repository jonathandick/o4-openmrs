// The foundation's one function for calling the backend (specs/o4-modules.md, rule 2). A module
// imports it in the files of its src/data/ folder and nowhere else; the build refuses any other
// file that does (packages/assemble/src/o4-modules.ts).
//
// The call itself is O3's own (`openmrsFetch`), so a module's calls go to the same backend, with
// the same login and the same handling of a session that has ended, as every O3 module's.
import { openmrsFetch } from '@openmrs/esm-framework';

/** What a call may carry besides its address. */
export interface BackendCall {
  /** GET when left out. */
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  /** Lets the caller give the call up. */
  signal?: AbortSignal;
}

/**
 * Calls the backend and gives back what it answered, read as JSON (nothing, for an empty answer).
 * `path` is the address below the backend's own, starting with a slash: `/ws/rest/v1/session`.
 * A refusal by the backend (any answer that is not a success) is thrown as an error.
 */
export async function callBackend<T = unknown>(path: string, call: BackendCall = {}): Promise<T> {
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error(`callBackend: "${path}" is not an address below the backend's own`);
  }
  const response = await openmrsFetch(path, {
    method: call.method ?? 'GET',
    ...(call.body === undefined
      ? {}
      : { body: call.body as object, headers: { 'Content-Type': 'application/json' } }),
    ...(call.signal === undefined ? {} : { signal: call.signal }),
  });
  return response.data as T;
}
