// A browser scenario of the made-up module that reaches the backend by the names the command
// gives (amendment 2 of specs/o4-modules.md, rule 18 and scenario 27): it joins /ws/rest/v1/session
// to O4_BACKEND_URL as given, logs in with O4_BACKEND_USER and O4_BACKEND_PASSWORD, and must be
// answered as that user, logged in.
/* global process, Buffer */
import { expect, test } from '@playwright/test';

test('the module scenario reaches the backend by O4_BACKEND_URL as given', async ({ request }) => {
  const backend = process.env.O4_BACKEND_URL ?? '';
  const user = process.env.O4_BACKEND_USER ?? '';
  const password = process.env.O4_BACKEND_PASSWORD ?? '';
  expect(backend, "O4_BACKEND_URL is OpenMRS's web application, ending /openmrs").toMatch(
    /^https?:\/\/.+\/openmrs$/,
  );
  expect(user, 'O4_BACKEND_USER is given').not.toBe('');
  expect(password, 'O4_BACKEND_PASSWORD is given').not.toBe('');
  const answer = await request.get(`${backend}/ws/rest/v1/session`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`,
    },
  });
  expect(answer.status(), `${backend}/ws/rest/v1/session answers`).toBe(200);
  const session = await answer.json();
  expect(session.authenticated, 'answered as a logged-in user').toBe(true);
  // The test backend's admin has an empty username and the system id "admin".
  expect([session.user?.username, session.user?.systemId], 'answered as O4_BACKEND_USER').toContain(
    user,
  );
});
