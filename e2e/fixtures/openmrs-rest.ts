// Minimal OpenMRS REST client for test setup only. This is harness code, not app code:
// the app reaches the backend through its own data layer (packages/core/src/data/).
// Runs against the Docker backend in openmrs/docker-compose.yml, never dev3.

export const openmrsUrl = process.env['OPENMRS_URL'] ?? 'http://localhost:8080/openmrs';
export const adminUser = process.env['OPENMRS_USER'] ?? 'admin';
export const adminPassword = process.env['OPENMRS_PASSWORD'] ?? 'Admin123';

const restBase = `${openmrsUrl}/ws/rest/v1`;
const authHeader = `Basic ${btoa(`${adminUser}:${adminPassword}`)}`;

export class RestError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(`${method} ${path} failed with HTTP ${String(status)}: ${body.slice(0, 500)}`);
    this.name = 'RestError';
  }
}

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const init: RequestInit = {
    method,
    headers: {
      Authorization: authHeader,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
  };
  if (body !== undefined) init.body = JSON.stringify(body);
  const response = await fetch(`${restBase}${path}`, init);
  const text = await response.text();
  if (!response.ok) throw new RestError(method, path, response.status, text);
  return text === '' ? undefined : (JSON.parse(text) as unknown);
}

export function restGet<T>(path: string): Promise<T> {
  return call('GET', path) as Promise<T>;
}

export function restPost<T>(path: string, body: unknown): Promise<T> {
  return call('POST', path, body) as Promise<T>;
}

export async function restDelete(path: string): Promise<void> {
  await call('DELETE', path);
}

export interface Results<T> {
  results: T[];
}
