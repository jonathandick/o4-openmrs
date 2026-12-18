// Building the full site with modules, and reading what the build says
// (specs/o4-modules.md, "The slice's interface": naming a module, the build report's `o4Modules`,
// the wording of a refusal).
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { assemble, tail, type Ran } from '../../site/support/commands.js';
import { fullSiteArg, o4PackageOption, reportName, workDir } from './env.js';

export const buildsDir = path.join(workDir, 'builds');

export interface ModuleBuild {
  /** A short name, also the folder the build is written to. */
  name: string;
  /** Modules by name to folder (absolute, or from the repo). */
  modules: Record<string, string>;
}

export function outDir(build: ModuleBuild): string {
  return path.join(buildsDir, build.name);
}

/** `o4-assemble build --site sites/reference-48 --out <dir> --o4-package <name>=<folder> ...` */
export function runBuild(build: ModuleBuild, timeoutMs = 15 * 60_000): Promise<Ran> {
  rmSync(outDir(build), { recursive: true, force: true });
  const args = ['build', '--site', fullSiteArg, '--out', outDir(build)];
  for (const [name, dir] of Object.entries(build.modules)) {
    args.push(o4PackageOption, `${name}=${dir}`);
  }
  return assemble(args, { timeoutMs });
}

export function isBuilt(dir: string): boolean {
  return existsSync(path.join(dir, 'index.html'));
}

export interface ModuleEntry {
  name: string;
  contract: unknown;
  screens: { path: string; component: string }[];
  pieces: { name: string; slots: string[]; component: string }[];
}

export interface Report {
  packages?: Record<string, unknown>;
  o4Routes?: unknown;
  o4Modules?: ModuleEntry[];
  files?: { path: string; module?: string }[];
  [key: string]: unknown;
}

export function readReport(dir: string): Report {
  return JSON.parse(readFileSync(path.join(dir, reportName), 'utf8')) as Report;
}

/** The interface: what a failed build prints first on its error output. */
export const failedLine = 'o4-assemble: the build FAILED';

/**
 * The problems a refused build gives: each non-empty line after the "FAILED" line, without the
 * list mark ("- ") the build puts before it.
 */
export function problemsOf(output: string): string[] {
  const lines = output.split('\n');
  const at = lines.findIndex((line) => line.includes(failedLine));
  if (at < 0) return [];
  return lines
    .slice(at + 1)
    .map((line) => line.trim().replace(/^- /, ''))
    .filter((line) => line !== '');
}

/** The interface's four faults of the rule on backend calls (scenario 6). */
export const backendFaults = {
  backendFunction: "it imports @o4/backend, the foundation's function for calling the backend",
  openmrsFetch: "it uses openmrsFetch, O3's function for calling the backend",
  fetch: "it uses fetch, the browser's function for calling a server",
  xhr: "it uses XMLHttpRequest, the browser's way of calling a server",
} as const;

export type BackendFault = keyof typeof backendFaults;

/** The interface's whole refusal line for a backend call outside src/data/. */
export function backendRefusal(moduleName: string, file: string, fault: BackendFault): string {
  return `${moduleName}: ${file}: ${backendFaults[fault]}. In a module only the files of src/data/ may call the backend`;
}

/** What a failed check prints of a build. */
export function said(ran: Ran): string {
  return `exit code ${String(ran.code)}${ran.timedOut ? ' (timed out)' : ''} after ${ran.seconds.toFixed(1)} s; the build said:\n${tail(ran.output, 30)}`;
}
