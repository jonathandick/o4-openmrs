// Step 0 trivial check: the demo admin can log in to the harness backend.
// Runs against the Docker backend in openmrs/docker-compose.yml, never dev3.
import { expect, test } from 'vitest';

const baseUrl = process.env['OPENMRS_URL'] ?? 'http://localhost:8080/openmrs';
const user = process.env['OPENMRS_USER'] ?? 'admin';
const password = process.env['OPENMRS_PASSWORD'] ?? 'Admin123';

interface SessionResponse {
  authenticated: boolean;
  // The demo admin has an empty username; its login name is in systemId.
  user?: { username?: string; systemId?: string };
}

test('demo admin gets an authenticated REST session', { tags: ['release'] }, async () => {
  const response = await fetch(`${baseUrl}/ws/rest/v1/session`, {
    headers: { Authorization: `Basic ${btoa(`${user}:${password}`)}` },
  });
  expect(response.status).toBe(200);
  const body = (await response.json()) as SessionResponse;
  expect(body.authenticated).toBe(true);
  expect([body.user?.username, body.user?.systemId]).toContain(user);
});

test('wrong password is not authenticated', { tags: ['release'] }, async () => {
  const response = await fetch(`${baseUrl}/ws/rest/v1/session`, {
    headers: { Authorization: `Basic ${btoa(`${user}:not-the-password`)}` },
  });
  const body = (await response.json()) as SessionResponse;
  expect(body.authenticated).toBe(false);
});
