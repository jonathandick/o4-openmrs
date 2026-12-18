// Reading <out>/o4-build-report.json, the report every build must write
// (specs/site-build-first-experiment.md, "Contract: commands the build side provides").
//
// The spec names the three keys but not their exact shape, so this reader accepts the two
// natural shapes for `modules` and `files` and says clearly what it expects otherwise:
//
//   modules: { "<name>": "<version>", ... }        or  [{ name, version }, ...]
//   timings: { "<stage>": seconds, ..., "total": seconds }
//   files:   [{ path, size, module }, ...]         or  { "<path>": { size, module }, ... }
//
// `path` is relative to the output folder, with forward slashes. `size` is in bytes.
// `module` is the package name of the module the file belongs to, or null for shared files.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const reportName = 'o4-build-report.json';

export interface ReportFile {
  path: string;
  size: number;
  module: string | null;
}

export interface BuildReport {
  modules: Record<string, string>;
  timings: Record<string, number>;
  files: ReportFile[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readModules(raw: unknown, where: string): Record<string, string> {
  const modules: Record<string, string> = {};
  if (Array.isArray(raw)) {
    for (const entry of raw as unknown[]) {
      if (!isRecord(entry) || typeof entry['name'] !== 'string') {
        throw new Error(`${where}: each entry of "modules" needs a "name" and a "version"`);
      }
      modules[entry['name']] = String(entry['version']);
    }
  } else if (isRecord(raw)) {
    for (const [name, version] of Object.entries(raw)) modules[name] = String(version);
  } else {
    throw new Error(`${where}: "modules" must list the names and versions built`);
  }
  return modules;
}

function readFile(entry: unknown, filePath: unknown, where: string): ReportFile {
  if (!isRecord(entry) || typeof filePath !== 'string' || typeof entry['size'] !== 'number') {
    throw new Error(`${where}: each entry of "files" needs "path", "size" (bytes) and "module"`);
  }
  const owner = entry['module'];
  if (owner !== null && typeof owner !== 'string') {
    throw new Error(`${where}: "module" of ${filePath} must be a package name or null`);
  }
  return { path: filePath.replace(/^\.\//, ''), size: entry['size'], module: owner };
}

export function readReport(outDir: string): BuildReport {
  const where = path.join(outDir, reportName);
  if (!existsSync(where)) throw new Error(`The build wrote no report: ${where} does not exist`);
  const raw: unknown = JSON.parse(readFileSync(where, 'utf8'));
  if (!isRecord(raw)) throw new Error(`${where} is not a JSON object`);

  const timings: Record<string, number> = {};
  if (!isRecord(raw['timings'])) throw new Error(`${where}: "timings" is missing`);
  for (const [stage, seconds] of Object.entries(raw['timings'])) {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
      throw new Error(`${where}: timing "${stage}" is not a number of seconds`);
    }
    timings[stage] = seconds;
  }

  const rawFiles = raw['files'];
  let files: ReportFile[];
  if (Array.isArray(rawFiles)) {
    files = (rawFiles as unknown[]).map((entry) =>
      readFile(entry, isRecord(entry) ? entry['path'] : undefined, where),
    );
  } else if (isRecord(rawFiles)) {
    files = Object.entries(rawFiles).map(([filePath, entry]) => readFile(entry, filePath, where));
  } else {
    throw new Error(`${where}: "files" is missing`);
  }

  return { modules: readModules(raw['modules'], where), timings, files };
}

/** The report with the one part that legitimately differs between two builds removed. */
export function reportWithoutTimings(outDir: string): string {
  const raw: unknown = JSON.parse(readFileSync(path.join(outDir, reportName), 'utf8'));
  if (!isRecord(raw)) throw new Error(`${reportName} is not a JSON object`);
  const rest: Record<string, unknown> = { ...raw };
  delete rest['timings'];
  return JSON.stringify(rest);
}
