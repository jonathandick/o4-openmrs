/* global process */
// Before the scenarios: gives the site's settings file another name, in the site's folder beside the
// copy of the module, and in the script file there that names it. The old name goes, so the module's
// setting is on its screen only where the app reads the new one. Then the foundation's own login.
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const served = 'o4-module-site-settings.json';
const renamed = 'made-up-module.config.json';

export default async function rename() {
  const site = path.join(process.env['O4_MODULE_COPY'], '..', 'dist');
  let changed = 0;
  for (const name of readdirSync(site).filter((one) => one.endsWith('.js'))) {
    const file = path.join(site, name);
    const text = readFileSync(file, 'utf8');
    if (!text.includes(served)) continue;
    writeFileSync(file, text.replaceAll(served, renamed));
    changed += 1;
  }
  if (changed === 0) throw new Error(`no script file in ${site} names ${served}`);
  renameSync(path.join(site, served), path.join(site, renamed));
  // The command runs its browser runner from the foundation's folder.
  const login = path.join(process.cwd(), 'scripts/module-check/login.setup.mjs');
  await (await import(pathToFileURL(login).href)).default();
}
