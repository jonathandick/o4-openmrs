// The made-up module's set-up script (amendment 1 of specs/o4-modules.md): adds one made-up thing
// to the Docker test backend, so that the module can be tried. Run by `npm run check:module`
// after the build and before the module's browser scenarios. Synthetic content only.
//
// The made-up thing is an encounter type with a made-up name. The script looks it up by name
// first and adds it only when it is not there, so it is safe to run twice.
//
// It is told the backend's address and login by the command. The amendment does not name how;
// the names below are provisional (e2e/o4-modules/README.md, "For the builder"). The address is
// the one of OpenMRS's web application, for example http://localhost:8080/openmrs.
/* global process, console, fetch, btoa */
const address = process.env.O4_BACKEND_URL;
const user = process.env.O4_BACKEND_USER;
const password = process.env.O4_BACKEND_PASSWORD;

const name = 'O4 made-up module: made-up encounter type';
const said = 'made-up module test-backend set-up script';

if (!address || !user || !password) {
  console.error(`${said}: not told the backend's address and login`);
  process.exit(1);
}

const rest = `${address.replace(/\/+$/, '')}/ws/rest/v1`;
const authorization = `Basic ${btoa(`${user}:${password}`)}`;

async function call(method, path, body) {
  const response = await fetch(`${rest}${path}`, {
    method,
    headers: {
      Authorization: authorization,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${said}: ${method} ${path} answered ${String(response.status)}: ${text}`);
  }
  return text === '' ? undefined : JSON.parse(text);
}

const found = await call(
  'GET',
  `/encountertype?q=${encodeURIComponent(name)}&v=custom:(uuid,name)`,
);
if ((found?.results ?? []).some((one) => one?.name === name)) {
  console.log(`${said}: "${name}" is already there; left as it is`);
} else {
  await call('POST', '/encountertype', {
    name,
    description: 'Made up for the checks of the O4 made-up module. Synthetic.',
  });
  console.log(`${said}: added "${name}"`);
}
