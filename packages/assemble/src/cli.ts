// The command line of o4-assemble. Contract: specs/site-build-first-experiment.md.
import path from 'node:path';
import { parseArgs } from 'node:util';
import { build } from './build.ts';
import { checkConfig } from './check-config.ts';
import { forO3 } from './for-o3.ts';
import { lock } from './lock.ts';
import { parseO4Packages } from './o4-packages.ts';
import { parseStandIns } from './standins.ts';
import { createServer, listen, spaPath } from './serve.ts';

const usage = `Usage:
  o4-assemble build --site <dir> [--modules <file>] [--out <dir>] [--config-url <address>]...
      [--o4-package <name>=<folder>]...
      (--o4-package: an O4 package that replaces nothing, added to the site's "o4Packages")
      (--config-url: a site config file the app loads at start, once per file, in order; the
      site's own settings file is the default)
      (for the checks only: --stand-in <O4's shell package>=<folder>, a faulty shell)
  o4-assemble serve --dir <built dir> [--port <n>]
  o4-assemble check-config --site <dir> --config <file>
  o4-assemble lock --site <dir>
  o4-assemble for-o3 <module folder> --out <dir> [--allow-mocked] [--site <dir>]
      (a module's O3 version: one package file that O3's own "openmrs assemble" takes; --site is
      the site whose installed tools are used, sites/reference-48 by default)

serve: the port defaults to $PORT, then 4300. Requests under /openmrs/ that are not app files
go to $OPENMRS_BACKEND (default http://localhost:8080).`;

function fail(message: string): number {
  console.error(`o4-assemble: ${message}`);
  return 1;
}

async function runBuild(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: {
      site: { type: 'string' },
      modules: { type: 'string' },
      out: { type: 'string' },
      'stand-in': { type: 'string', multiple: true },
      'config-url': { type: 'string', multiple: true },
      'o4-package': { type: 'string', multiple: true },
    },
  });
  if (values.site === undefined) return fail(`build needs --site\n${usage}`);
  const configUrls = values['config-url'];
  const result = await build({
    siteDir: values.site,
    modulesFile: values.modules,
    outDir: values.out,
    ...(configUrls === undefined ? {} : { configUrls }),
    o4Packages: parseO4Packages(values['o4-package'] ?? []),
    standIns: parseStandIns(values['stand-in'] ?? []),
  });
  if (!result.ok) {
    console.error(
      `\no4-assemble: the build FAILED (${String(result.problems.length)} problem(s)):`,
    );
    for (const problem of result.problems) console.error(`\n  - ${problem}`);
    return 1;
  }
  return 0;
}

async function runServe(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: { dir: { type: 'string' }, port: { type: 'string' } },
  });
  if (values.dir === undefined) return fail(`serve needs --dir\n${usage}`);
  const port = Number(values.port ?? process.env['PORT'] ?? '4300');
  if (!Number.isInteger(port) || port <= 0) return fail(`"${String(values.port)}" is not a port`);
  const backend = new URL(process.env['OPENMRS_BACKEND'] ?? 'http://localhost:8080');
  const dir = path.resolve(values.dir);
  const server = createServer({ dir, port, backend });
  await listen(server, port);
  console.log(`o4-assemble: serving ${dir}`);
  console.log(`  http://localhost:${String(port)}${spaPath}  (API passed to ${backend.origin})`);
  await new Promise<void>((resolve) => {
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.once(signal, () => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      });
    }
  });
  return 0;
}

async function runCheckConfig(args: string[]): Promise<number> {
  const { values } = parseArgs({
    args,
    options: { site: { type: 'string' }, config: { type: 'string' } },
  });
  if (values.site === undefined || values.config === undefined) {
    return fail(`check-config needs --site and --config\n${usage}`);
  }
  return (await checkConfig({ siteDir: values.site, configFile: values.config })) ? 0 : 1;
}

async function runLock(args: string[]): Promise<number> {
  const { values } = parseArgs({ args, options: { site: { type: 'string' } } });
  if (values.site === undefined) return fail(`lock needs --site\n${usage}`);
  await lock(values.site);
  return 0;
}

async function runForO3(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      site: { type: 'string' },
      'allow-mocked': { type: 'boolean' },
    },
  });
  const [folder, ...more] = positionals;
  if (folder === undefined || more.length > 0 || values.out === undefined) {
    return fail(`for-o3 needs one module folder and --out\n${usage}`);
  }
  const result = await forO3({
    moduleDir: folder,
    outDir: values.out,
    allowMocked: values['allow-mocked'] === true,
    siteDir: values.site ?? path.join(import.meta.dirname, '../../../sites/reference-48'),
  });
  if (!result.ok) {
    console.error(
      `\no4-assemble: no O3 version was made (${String(result.problems.length)} problem(s)):`,
    );
    for (const problem of result.problems) console.error(`\n  - ${problem}`);
    return 1;
  }
  console.log(`o4-assemble: the module's O3 version is ${String(result.packageFile)}`);
  return 0;
}

export async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case 'build':
        return await runBuild(rest);
      case 'serve':
        return await runServe(rest);
      case 'lock':
        return await runLock(rest);
      case 'for-o3':
        return await runForO3(rest);
      case 'check-config':
        return await runCheckConfig(rest);
      default:
        return fail(`unknown command "${String(command)}"\n${usage}`);
    }
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}
