// Running the build side's contract commands (specs/site-build-first-experiment.md), and
// fingerprinting folders so builds and installed packages can be compared byte for byte.
import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { assembleCli, repoRoot } from './env.js';

export interface Ran {
  /** Exit code, or null if the process was killed (for example by the time limit). */
  code: number | null;
  /** Everything the command printed, standard output and errors together. */
  output: string;
  seconds: number;
  timedOut: boolean;
}

export interface RunOptions {
  timeoutMs: number;
  env?: Record<string, string>;
}

/** Runs a command from the repo root, as the contract says, and waits for it to end. */
export function run(command: string, args: string[], options: RunOptions): Promise<Ran> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const child = spawn(command, args, {
      cwd: repoRoot,
      env: { ...process.env, IBM_TELEMETRY_DISABLED: 'true', ...options.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    let timedOut = false;
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, options.timeoutMs);
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, output, seconds: (Date.now() - started) / 1000, timedOut });
    });
  });
}

export function npmRun(script: string, options: RunOptions): Promise<Ran> {
  return run('npm', ['run', script], options);
}

/** `node packages/assemble/bin/o4-assemble.js <args>`, the contract's direct command. */
export function assemble(args: string[], options: RunOptions): Promise<Ran> {
  return run(process.execPath, [path.relative(repoRoot, assembleCli), ...args], options);
}

/** The last part of a command's output, for failure messages. */
export function tail(output: string, lines = 40): string {
  return output.trimEnd().split('\n').slice(-lines).join('\n');
}

export interface Server {
  url: string;
  stop: () => Promise<void>;
}

/** Starts a long-running server command and waits until `url` answers. */
export async function startServer(
  command: string,
  args: string[],
  url: string,
  env: Record<string, string> = {},
): Promise<Server> {
  // Something already answering on this address would be mistaken for the server started here.
  const taken = await fetch(url, { signal: AbortSignal.timeout(2_000) }).then(
    () => true,
    () => false,
  );
  if (taken) throw new Error(`${url} is already being served. Stop that server and run again.`);

  let output = '';
  let exited = false;
  const child: ChildProcess = spawn(command, args, {
    cwd: repoRoot,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true, // its own process group, so stop() also ends anything it started
  });
  child.stdout?.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  child.stderr?.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
  child.on('close', () => (exited = true));

  const stop = (): Promise<void> =>
    new Promise((resolve) => {
      if (exited || child.pid === undefined) {
        resolve();
        return;
      }
      child.on('close', () => {
        resolve();
      });
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        resolve();
      }
    });

  const deadline = Date.now() + 60_000;
  for (;;) {
    // `exited` is set by the event handler above while this loop waits.
    if (exited as boolean) {
      throw new Error(
        `"${command} ${args.join(' ')}" ended before serving ${url}:\n${tail(output)}`,
      );
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return { url, stop };
    } catch {
      // not up yet
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(
        `"${command} ${args.join(' ')}" did not serve ${url} within 60 s:\n${tail(output)}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

export interface FileFingerprint {
  sha256: string;
  size: number;
}

export function sha256(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

/** Every file under `dir` (relative path with forward slashes) with its hash and size. */
export function fingerprintTree(dir: string): Map<string, FileFingerprint> {
  const files = new Map<string, FileFingerprint>();
  const walk = (folder: string): void => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const data = readFileSync(full);
        const relative = path.relative(dir, full).split(path.sep).join('/');
        files.set(relative, { sha256: sha256(data), size: data.length });
      } else if (entry.isSymbolicLink()) {
        // Installed packages hold links (for example node_modules/.bin). A link is
        // fingerprinted by where it points.
        const relative = path.relative(dir, full).split(path.sep).join('/');
        files.set(relative, { sha256: `link:${readlinkSync(full)}`, size: 0 });
      } else {
        throw new Error(`${full} is not a file, a folder or a link`);
      }
    }
  };
  walk(dir);
  return files;
}

/** Paths whose content differs, or that exist on one side only. Empty means identical. */
export function differences(
  before: Map<string, FileFingerprint>,
  after: Map<string, FileFingerprint>,
): string[] {
  const found: string[] = [];
  for (const [file, was] of before) {
    const now = after.get(file);
    if (now === undefined) found.push(`${file}: gone`);
    else if (now.sha256 !== was.sha256) found.push(`${file}: content changed`);
  }
  for (const file of after.keys()) {
    if (!before.has(file)) found.push(`${file}: new`);
  }
  return found.sort();
}
