// Asking Docker what is running. The checks' own questions use the machine's normal
// command path and Docker settings; only the script under test gets the bare path.
import { execFile } from 'node:child_process';
import { parseInspect, type ContainerInfo } from './ports.js';

export interface DockerAnswer {
  code: number;
  stdout: string;
  stderr: string;
}

export function docker(
  args: string[],
  options: { timeoutSeconds?: number; env?: NodeJS.ProcessEnv } = {},
): Promise<DockerAnswer> {
  return new Promise((resolve) => {
    execFile(
      'docker',
      args,
      {
        timeout: (options.timeoutSeconds ?? 60) * 1000,
        maxBuffer: 64 * 1024 * 1024,
        env: options.env ?? process.env,
      },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : 1;
        resolve({ code, stdout, stderr: error === null ? stderr : `${stderr}\n${error.message}` });
      },
    );
  });
}

/** Null if Docker answers, or its own words if it does not. */
export async function dockerProblem(): Promise<string | null> {
  const answer = await docker(['info', '--format', '{{.ServerVersion}}'], { timeoutSeconds: 30 });
  return answer.code === 0 ? null : answer.stderr.trim();
}

/** Every container that is running on this machine now. */
export async function runningContainers(): Promise<ContainerInfo[]> {
  const listed = await docker(['ps', '--quiet', '--no-trunc']);
  if (listed.code !== 0) throw new Error(`"docker ps" failed:\n${listed.stderr}`);
  const ids = listed.stdout.split('\n').filter((id) => id.trim() !== '');
  if (ids.length === 0) return [];
  const inspected = await docker(['inspect', ...ids]);
  if (inspected.code !== 0) throw new Error(`"docker inspect" failed:\n${inspected.stderr}`);
  return parseInspect(inspected.stdout);
}

export function describeContainers(containers: ContainerInfo[]): string {
  return containers
    .map(
      (c) =>
        `  ${c.name} (${c.image.slice(0, 60)}${c.project === null ? '' : `, project ${c.project}`})`,
    )
    .join('\n');
}

/**
 * Of the containers running now, those that belong to the same work as `known`: the same
 * container, or the same compose project.
 */
export function sameProject(now: ContainerInfo[], known: ContainerInfo[]): ContainerInfo[] {
  const ids = new Set(known.map((c) => c.id));
  const projects = new Set(known.map((c) => c.project).filter((p) => p !== null));
  return now.filter((c) => ids.has(c.id) || (c.project !== null && projects.has(c.project)));
}
