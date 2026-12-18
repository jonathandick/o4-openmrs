// Running the harness's commands (docker compose, the harness scripts, the database client)
// for scenarios 1 to 5 of specs/prefilled-test-backend.md, and timing them with this
// process's own clock. Everything runs from the repo root, as the spec's contract says.
import { spawn } from 'node:child_process';
import { countsSql, parseCountsOutput, type Counts } from './manifest.js';
import { defaultComposeFile, envOr, repoRoot } from './repo-files.js';

/** The compose file that starts the pair under test. */
export const composeFile = envOr('OPENMRS_COMPOSE_FILE', defaultComposeFile);

export interface CommandResult {
  /** The command as a person would type it. */
  shown: string;
  /** Exit code, or null if the command could not start or was stopped for taking too long. */
  code: number | null;
  stdout: string;
  stderr: string;
  seconds: number;
  timedOut: boolean;
}

export function secondsSince(startMs: number): number {
  return (performance.now() - startMs) / 1000;
}

/** Seconds with one decimal, for messages. */
export function fmt(seconds: number): string {
  return seconds.toFixed(1);
}

function lastLines(text: string, count: number): string {
  const lines = text.trimEnd().split('\n');
  return lines.slice(-count).join('\n');
}

/**
 * Run a command and wait for it. Never throws: the caller decides what a failure means.
 * The command line and the end of its output are printed, so the run's log shows what
 * happened. `quiet` leaves a command that succeeded out of the log (for small questions
 * whose answers the caller reads itself); a failure is always printed.
 */
export function run(
  command: string,
  args: string[],
  options: { timeoutSeconds: number; quiet?: boolean },
): Promise<CommandResult> {
  const shown = [command, ...args].join(' ');
  const start = performance.now();
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let finished = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, options.timeoutSeconds * 1000);

    const finish = (code: number | null, startError?: Error): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (startError !== undefined) stderr += `\ncould not run: ${startError.message}`;
      const result = { shown, code, stdout, stderr, seconds: secondsSince(start), timedOut };
      const outcome = timedOut
        ? `stopped after ${String(options.timeoutSeconds)} s without finishing`
        : `exit code ${String(code)}`;
      if (options.quiet !== true || code !== 0) {
        const output = lastLines(stdout + stderr, 40);
        console.log(
          `$ ${shown}\n  (${outcome}, ${fmt(result.seconds)} s)${output === '' ? '' : `\n${output}`}`,
        );
      }
      resolve(result);
    };

    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString('utf8')));
    child.on('error', (error) => {
      finish(null, error);
    });
    child.on('close', (code) => {
      finish(code);
    });
    // A command stopped for taking too long may leave children holding its output open,
    // so "close" could come much later. Its own exit is enough then.
    child.on('exit', () => {
      if (timedOut) finish(null);
    });
  });
}

/** Throw, with the command's own words, unless it succeeded. */
export function mustSucceed(result: CommandResult, what: string): void {
  if (result.code === 0) return;
  const why = result.timedOut ? 'did not finish in time' : `exit code ${String(result.code)}`;
  throw new Error(
    `${what}: \`${result.shown}\` failed (${why}).\n${lastLines(result.stdout + result.stderr, 40)}`,
  );
}

export function compose(
  args: string[],
  options: { timeoutSeconds: number; quiet?: boolean },
): Promise<CommandResult> {
  return run('docker', ['compose', '-f', composeFile, ...args], options);
}

// ---------------------------------------------------------------------------------------
// The spec's commands

/** The longest the checks wait for "ready" before giving up, as harness/check.sh does. */
export const maxWaitSeconds = Number(envOr('OPENMRS_WAIT_TIMEOUT', '1500'));
if (!Number.isSafeInteger(maxWaitSeconds) || maxWaitSeconds <= 0) {
  throw new Error('OPENMRS_WAIT_TIMEOUT must be a whole number of seconds, more than zero.');
}

/**
 * "Ready" means scripts/openmrs-wait.sh succeeds. Waits up to `maxWaitSeconds`, well past
 * the spec's limits, so that a slow start is measured and reported, not just cut off, and
 * so that the later scenarios still have a backend to run against.
 */
export function waitUntilReady(): Promise<CommandResult> {
  return run('scripts/openmrs-wait.sh', [String(maxWaitSeconds)], {
    timeoutSeconds: maxWaitSeconds + 60,
  });
}

/** `harness/reset.sh`, which by contract also waits until the backend is ready. */
export function resetScript(): Promise<CommandResult> {
  return run('harness/reset.sh', [], { timeoutSeconds: 2 * maxWaitSeconds + 600 });
}

// ---------------------------------------------------------------------------------------
// The database, read directly ("How the counts are taken")

function validName(name: string): boolean {
  return /^[A-Za-z0-9_.-]+$/.test(name);
}

/** Run one query with the `mariadb` client inside the `db` container; the raw answer. */
async function sql(query: string): Promise<string> {
  const result = await compose(
    [
      'exec',
      '-T',
      'db',
      'mariadb',
      '--user=openmrs',
      '--password=openmrs',
      '--batch',
      '--skip-column-names',
      '--execute',
      query,
      'openmrs',
    ],
    { timeoutSeconds: 120, quiet: true },
  );
  mustSucceed(result, 'Reading the database');
  return result.stdout;
}

/** The five counts of the spec, straight from the database. */
export async function readCounts(): Promise<Counts> {
  return parseCountsOutput(await sql(countsSql));
}

/** How many person rows have this uuid, voided or not: 1 if the patient is saved, else 0. */
export async function personRows(uuid: string): Promise<number> {
  if (!/^[0-9a-fA-F-]{36}$/.test(uuid)) throw new Error(`Not a uuid: "${uuid}"`);
  const answer = (await sql(`SELECT COUNT(*) FROM person WHERE uuid = '${uuid}'`)).trim();
  if (!/^\d+$/.test(answer)) throw new Error(`Unexpected answer from the database: "${answer}"`);
  return Number(answer);
}

// ---------------------------------------------------------------------------------------
// "With the images already downloaded, nothing running and no data left over"

/** The images the compose file starts, as docker compose resolves them. */
async function composeImageList(): Promise<string[]> {
  const result = await compose(['config', '--images'], { timeoutSeconds: 60, quiet: true });
  mustSucceed(result, 'Listing the images of the compose file');
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

async function imageIsLocal(image: string): Promise<boolean> {
  const result = await run('docker', ['image', 'inspect', '--format', '{{.Id}}', image], {
    timeoutSeconds: 60,
    quiet: true,
  });
  return result.code === 0;
}

/**
 * Make sure every image of the compose file is in the local Docker, downloading any that
 * is not. Returns the seconds spent downloading (0 when everything was already there).
 * This happens before the clock of scenario 1 starts.
 */
export async function ensureImagesDownloaded(): Promise<number> {
  let seconds = 0;
  for (const image of await composeImageList()) {
    if (await imageIsLocal(image)) continue;
    const pull = await run('docker', ['pull', image], { timeoutSeconds: 3600 });
    seconds += pull.seconds;
    mustSucceed(pull, `The image ${image} is not in the local Docker and could not be downloaded`);
  }
  return seconds;
}

/**
 * Remove the compose project's containers and volumes, then check that none is left
 * ("No data left over ... means the containers and any Docker volumes of the compose
 * project have been removed").
 */
export async function removeContainersAndData(): Promise<void> {
  mustSucceed(
    await compose(['down', '--volumes'], { timeoutSeconds: 600 }),
    'Removing the containers and their data',
  );

  // The two services are named explicitly: the root docker-compose.yml shares this project's
  // name on purpose, and its other containers (O3's frontend and gateway) hold no data.
  const containers = await compose(['ps', '--all', '--quiet', 'backend', 'db'], {
    timeoutSeconds: 60,
    quiet: true,
  });
  mustSucceed(containers, 'Listing the containers that are left');
  if (containers.stdout.trim() !== '') {
    throw new Error(
      `Containers of the compose project are still there after "down --volumes":\n${containers.stdout}`,
    );
  }

  const config = await compose(['config', '--format', 'json'], { timeoutSeconds: 60, quiet: true });
  mustSucceed(config, 'Reading the name of the compose project');
  const project = (JSON.parse(config.stdout) as { name?: unknown }).name;
  if (typeof project !== 'string' || !validName(project)) {
    throw new Error(`Could not read the compose project's name from "docker compose config".`);
  }
  const volumes = await run(
    'docker',
    ['volume', 'ls', '--quiet', '--filter', `label=com.docker.compose.project=${project}`],
    { timeoutSeconds: 60, quiet: true },
  );
  mustSucceed(volumes, 'Listing the volumes that are left');
  if (volumes.stdout.trim() !== '') {
    throw new Error(
      `Volumes of the compose project "${project}" are still there after "down --volumes":\n${volumes.stdout}`,
    );
  }
}
