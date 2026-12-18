// The rules behind scenario 3 of specs/site-build-first-experiment.md ("nothing joined in
// the browser"), tried on made-up requests. Each case is a way a build could still be
// joining modules in the browser, or fetching from outside the build, while looking clean.
// If a rule stopped seeing one of them, scenario 3 would pass for the wrong reason.
//
// Real requests are checked in flow.scenario.ts; the like-for-like O3 there proves the two
// main rules against a real app. These cases cover what that O3 does not do.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { referenceO3 } from '../support/env.js';
import { analyse, type Seen } from '../support/network.js';

const target = referenceO3;
const page = `${target.baseUrl}home`;

function request(url: string, body: Buffer | string, resourceType = 'script'): Seen {
  return {
    step: 'made-up',
    method: 'GET',
    url,
    resourceType,
    status: 200,
    body: Buffer.isBuffer(body) ? body : Buffer.from(body),
  };
}

function kinds(seen: Seen[], inlineMaps: Record<string, string>[] = []): string[] {
  return analyse(seen, target, page, inlineMaps).violations.map((violation) => violation.kind);
}

/** A real script of the built folder, and its content. */
function builtScript(): { name: string; content: Buffer } {
  const name = readdirSync(target.dist).find((file) => file.endsWith('.js'));
  if (name === undefined) throw new Error(`No script in ${target.dist}`);
  return { name, content: readFileSync(path.join(target.dist, name)) };
}

test(
  '3 (rules). A built file, the app page and a backend call are allowed',
  { tag: '@candidate' },
  () => {
    const script = builtScript();
    const seen = [
      request(
        `${target.baseUrl}login`,
        readFileSync(path.join(target.dist, 'index.html')),
        'document',
      ),
      request(`${target.baseUrl}${script.name}`, script.content),
      request(
        new URL('/openmrs/ws/rest/v1/session', target.baseUrl).href,
        '{"authenticated":true}',
        'fetch',
      ),
    ];
    expect(kinds(seen)).toEqual([]);
  },
);

test(
  '3 (rules). An import map is seen under any name, from anywhere',
  { tag: '@candidate' },
  () => {
    const map = JSON.stringify({ imports: { '@openmrs/esm-login-app': './login/main.js' } });
    expect(kinds([request(`${target.baseUrl}modules.json`, map, 'fetch')])).toContain('import-map');
    expect(
      kinds([
        request(new URL('/openmrs/ws/rest/v1/o4/modules', target.baseUrl).href, map, 'fetch'),
      ]),
    ).toContain('import-map');
  },
);

test(
  '3 (rules). A routes registry is seen under any name, with or without the outer "routes" key',
  { tag: '@candidate' },
  () => {
    const routes = { '@openmrs/esm-login-app': { pages: [{ component: 'root', route: 'login' }] } };
    for (const body of [routes, { routes }, routes['@openmrs/esm-login-app']]) {
      expect(
        kinds([request(`${target.baseUrl}app-data.json`, JSON.stringify(body), 'fetch')]),
      ).toContain('routes-registry');
    }
  },
);

test(
  '3 (rules). An import map written into the page counts when the browser fetches a module from it',
  { tag: '@candidate' },
  () => {
    const script = builtScript();
    const seen = [request(`${target.baseUrl}${script.name}`, script.content)];
    const inline = [{ '@openmrs/esm-login-app': `./${script.name}` }];
    expect(kinds(seen, inline)).toEqual(['inline-import-map-used']);
    // Present but not used to fetch anything: nothing was joined in the browser.
    expect(kinds([], inline)).toEqual([]);
  },
);

test(
  '3 (rules). A file that is not in the built folder, or differs from it, is seen',
  { tag: '@candidate' },
  () => {
    const script = builtScript();
    expect(kinds([request(`${target.baseUrl}not-in-the-build.js`, 'void 0')])).toEqual([
      'outside-the-build',
    ]);
    expect(kinds([request(`${target.baseUrl}${script.name}`, 'something else')])).toEqual([
      'not-the-built-file',
    ]);
    expect(kinds([request(`${target.baseUrl}login`, '<html></html>', 'document')])).toEqual([
      'not-the-built-file',
    ]);
  },
);

test(
  '3 (rules). A request to another server or another path is seen',
  { tag: '@candidate' },
  () => {
    const script = builtScript();
    expect(kinds([request(`https://cdn.example.org/${script.name}`, script.content)])).toEqual([
      'outside-the-build',
    ]);
    expect(
      kinds([
        request(new URL(`/openmrs/frontend/${script.name}`, target.baseUrl).href, script.content),
      ]),
    ).toEqual(['outside-the-build']);
    expect(
      kinds([
        request(
          new URL(`/openmrs/spa/../other/${script.name}`, target.baseUrl).href,
          script.content,
        ),
      ]),
    ).toEqual(['outside-the-build']);
  },
);
