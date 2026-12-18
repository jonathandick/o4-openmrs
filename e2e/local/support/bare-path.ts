// Scenario 12 and the rule "Everything runs inside Docker": the script is always run with a
// command path that holds only docker, git and the shell tools that come with macOS. Node,
// npm, Java and database clients cannot be found on it, and neither can tools that exist on
// Linux but not on a Mac, which is where the script has to work.
import {
  accessSync,
  constants,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import path from 'node:path';

/** Always needed. The checks stop with a plain message if either is missing. */
export const requiredTools = ['docker', 'git'] as const;

/**
 * Tools that come with macOS (in /bin, /usr/bin, /sbin or /usr/sbin). Read generously: the
 * spec says "the shell tools that come with macOS" and "the basic shell tools" without a
 * list. Each is put on the path only if the machine running the checks has it.
 */
export const macosShellTools = [
  // shells and running things
  ...['sh', 'bash', 'zsh', 'env', 'xargs', 'time', 'nohup', 'nice', 'caffeinate', 'script'],
  // files and folders
  ...['cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'ls', 'ln', 'chmod', 'chown', 'touch', 'stat'],
  ...['find', 'mktemp', 'basename', 'dirname', 'pwd', 'readlink', 'realpath', 'file', 'df', 'du'],
  ...['tar', 'gzip', 'gunzip', 'zcat', 'zip', 'unzip', 'bzip2', 'dd', 'install', 'rsync'],
  // text
  ...['echo', 'printf', 'sed', 'awk', 'grep', 'egrep', 'fgrep', 'cut', 'tr', 'sort', 'uniq'],
  ...['head', 'tail', 'wc', 'tee', 'paste', 'join', 'fold', 'column', 'rev', 'nl', 'split'],
  ...['diff', 'cmp', 'comm', 'od', 'xxd', 'hexdump', 'strings', 'expand', 'less', 'more'],
  ...['base64', 'shasum', 'md5', 'cksum', 'uuidgen', 'iconv', 'plutil', 'jot', 'seq', 'bc', 'dc'],
  // tests and small helpers
  ...['test', '[', 'true', 'false', 'expr', 'sleep', 'date', 'yes', 'getopt', 'tput', 'clear'],
  ...['tty', 'stty', 'which', 'uname', 'id', 'whoami', 'hostname', 'logname', 'sw_vers', 'arch'],
  ...['sysctl', 'open', 'osascript', 'pbcopy', 'pbpaste', 'defaults', 'scutil', 'launchctl'],
  // processes and the network
  ...['ps', 'kill', 'killall', 'pkill', 'pgrep', 'lsof', 'netstat', 'ifconfig', 'nc', 'curl'],
  ...['ping', 'host', 'dig', 'nslookup', 'ssh', 'openssl'],
  // scripting languages that macOS itself carries or that arrive with git's own tools
  ...['perl', 'python3', 'ruby'],
] as const;

/** What must never be findable. A unit test keeps these out of the list above. */
export const forbiddenTools = [
  ...['node', 'nodejs', 'npm', 'npx', 'corepack', 'yarn', 'pnpm', 'bun', 'deno'],
  ...['java', 'javac', 'mvn', 'gradle'],
  ...['mysql', 'mariadb', 'mysqld', 'mariadbd', 'psql', 'postgres', 'sqlite3', 'nginx'],
] as const;

/** Is this file name allowed on the bare path? docker's own helpers (docker-*) are. */
export function allowedOnBarePath(name: string): boolean {
  if ((forbiddenTools as readonly string[]).includes(name)) return false;
  return (
    (requiredTools as readonly string[]).includes(name) ||
    (macosShellTools as readonly string[]).includes(name) ||
    name.startsWith('docker-')
  );
}

/**
 * Which file each allowed tool is, given the folders of a command path in order and what
 * each holds. The first folder that has a tool wins, as in a shell.
 */
export function chooseTools(folders: { dir: string; names: string[] }[]): Map<string, string> {
  const chosen = new Map<string, string>();
  for (const folder of folders) {
    for (const name of folder.names) {
      if (allowedOnBarePath(name) && !chosen.has(name)) {
        chosen.set(name, path.join(folder.dir, name));
      }
    }
  }
  return chosen;
}

function executables(dir: string): string[] {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names.filter((name) => {
    try {
      const file = path.join(dir, name);
      accessSync(file, constants.X_OK);
      return statSync(file).isFile();
    } catch {
      return false;
    }
  });
}

/**
 * Build the bare command path in `dir` (links to the allowed tools) and return it, with the
 * names of required tools this machine lacks.
 */
export function prepareBarePath(dir: string): { path: string; missing: string[] } {
  const folders = (process.env['PATH'] ?? '')
    .split(path.delimiter)
    .filter((folder) => folder !== '' && path.resolve(folder) !== path.resolve(dir))
    .map((folder) => ({ dir: folder, names: executables(folder) }));
  const chosen = chooseTools(folders);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [name, file] of chosen) symlinkSync(file, path.join(dir, name));
  return { path: dir, missing: requiredTools.filter((name) => !chosen.has(name)) };
}
