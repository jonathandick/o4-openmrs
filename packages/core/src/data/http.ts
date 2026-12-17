// The only module in the app that talks to the network. Everything else goes through
// the typed functions in this folder (AGENTS.md: backend access through the data layer only).

const REST = '/openmrs/ws/rest/v1';

/** The server could not be reached at all (network down, proxy gateway error). */
export class BackendUnreachableError extends Error {
  constructor() {
    super('Cannot reach the OpenMRS server.');
  }
}

/** The OpenMRS session is missing or has expired. */
export class SessionEndedError extends Error {
  constructor() {
    super('Your session has ended. Please log in again.');
  }
}

export class NotFoundError extends Error {}

/** Any other unexpected answer from the server. */
export class BackendError extends Error {
  constructor(readonly status: number) {
    super(`The OpenMRS server answered with an error (${String(status)}).`);
  }
}

interface RequestOptions {
  method?: 'GET' | 'DELETE';
  headers?: Record<string, string>;
  params?: Record<string, string>;
}

export async function rest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const query = options.params ? `?${new URLSearchParams(options.params).toString()}` : '';
  let response: Response;
  try {
    response = await fetch(`${REST}${path}${query}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        // Stops OpenMRS asking the browser for a login popup on 401.
        'Disable-WWW-Authenticate': 'true',
        ...options.headers,
      },
    });
  } catch {
    throw new BackendUnreachableError();
  }
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    throw new BackendUnreachableError();
  }
  if (response.status === 401 || response.status === 403) throw new SessionEndedError();
  if (response.status === 404) throw new NotFoundError();
  if (!response.ok) throw new BackendError(response.status);
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new BackendError(response.status);
  }
}
