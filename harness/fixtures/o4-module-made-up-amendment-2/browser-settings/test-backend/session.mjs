// The made-up module's set-up script for scenario 27 of amendment 2 (specs/o4-modules.md, rule 18).
// It adds nothing to the backend: it joins /ws/rest/v1/session to O4_BACKEND_URL exactly as given,
// logs in with O4_BACKEND_USER and O4_BACKEND_PASSWORD, and fails unless it is answered as that
// user (its username, or its system id: the test backend's admin has only the second), logged in. Safe to run twice. Synthetic content only.
/* global process, console, fetch, btoa */
const backend = process.env.O4_BACKEND_URL ?? '';
const user = process.env.O4_BACKEND_USER ?? '';
const password = process.env.O4_BACKEND_PASSWORD ?? '';
const said = 'made-up module scenario 27 set-up';

if (!/^https?:\/\/.+\/openmrs$/.test(backend) || user === '' || password === '') {
  console.error(
    `${said}: O4_BACKEND_URL must be OpenMRS's web application, ending /openmrs, and the login given; was "${backend}"`,
  );
  process.exit(1);
}

const response = await fetch(`${backend}/ws/rest/v1/session`, {
  headers: { Accept: 'application/json', Authorization: `Basic ${btoa(`${user}:${password}`)}` },
});
const text = await response.text();
let session;
try {
  session = JSON.parse(text);
} catch {
  session = undefined;
}
if (
  response.status !== 200 ||
  session?.authenticated !== true ||
  ![session?.user?.username, session?.user?.systemId].includes(user)
) {
  console.error(
    `${said}: ${backend}/ws/rest/v1/session answered ${String(response.status)}: ${text.slice(0, 300)}`,
  );
  process.exit(1);
}
console.log(`${said}: answered as ${user}, logged in`);
