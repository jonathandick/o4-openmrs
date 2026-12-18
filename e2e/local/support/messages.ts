// What the command prints, read as a person would: the closing lines of `up` (scenario 1)
// and the message when it cannot start (scenario 10). Pure functions, unit-tested.
import { loginPassword, loginUser, o3Address, o4Address } from './env.js';

/** How many closing lines count as "its last lines" (the spec gives no number). */
export const lastLineCount = 20;
/** The most lines a "one or two plain sentences" message may run to, with room for a progress line or two. */
export const plainMessageMaxLines = 12;

const ansi = new RegExp(String.fromCharCode(27) + '\\[[0-9;?]*[A-Za-z]', 'g');

/** The text as it would look on screen: colour codes removed, carriage-return rewrites resolved. */
export function asShown(output: string): string {
  return output
    .replace(ansi, '')
    .split('\n')
    .map((line) => line.split('\r').findLast((part) => part.trim() !== '') ?? '')
    .join('\n');
}

export function nonEmptyLines(output: string): string[] {
  return asShown(output)
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');
}

export function lastLines(output: string, count: number = lastLineCount): string {
  return nonEmptyLines(output).slice(-count).join('\n');
}

/**
 * Does the text state a length of time? Accepts the usual ways of writing one: "252 s",
 * "4 min 12 s", "4m12s", "3.5 minutes", "4:12". Addresses are removed first, so a port
 * number is never taken for a time.
 */
export function mentionsDuration(text: string): boolean {
  const withoutAddresses = text
    .replace(/\b[a-z]+:\/\/\S+/gi, ' ')
    .replace(/\b[\w.-]*[A-Za-z.][\w.-]*:\d{2,5}\b/g, ' ');
  return (
    /\d\s*(?:s|sec|secs|seconds?|m|min|mins|minutes?)\b/i.test(withoutAddresses) ||
    /\b\d+:\d{2}\b/.test(withoutAddresses)
  );
}

/** Scenario 1: what "the two addresses, the login, and the time it took" is missing from the last lines. */
export function missingFromLastLines(output: string): string[] {
  const end = lastLines(output);
  const missing: string[] = [];
  if (!end.includes(o4Address)) missing.push(`the O4 address ${o4Address}`);
  if (!end.includes(o3Address)) missing.push(`the O3 address ${o3Address}`);
  if (!new RegExp(`\\b${loginUser}\\b`).test(end)) missing.push(`the login name "${loginUser}"`);
  if (!end.includes(loginPassword)) missing.push(`the password "${loginPassword}"`);
  if (!mentionsDuration(end)) missing.push('the time it took (a number with seconds or minutes)');
  return missing;
}

export interface Mention {
  /** What the message has to say, in plain words, for the failure report. */
  what: string;
  pattern: RegExp;
}

/**
 * Scenario 10: "prints what is wrong and what to do, in one or two plain sentences".
 * Problems with a cannot-start message; empty when it is fine.
 */
export function plainMessageProblems(output: string, mentions: Mention[]): string[] {
  const lines = nonEmptyLines(output);
  const shown = lines.join('\n');
  const problems: string[] = [];
  if (lines.length === 0) problems.push('The command printed nothing.');
  if (lines.length > plainMessageMaxLines) {
    problems.push(
      `The command printed ${String(lines.length)} lines. The spec asks for one or two plain sentences; ` +
        `the check allows up to ${String(plainMessageMaxLines)} lines.`,
    );
  }
  for (const mention of mentions) {
    if (!mention.pattern.test(shown)) problems.push(`The message does not say ${mention.what}.`);
  }
  return problems;
}

export const dockerNotRunningMentions: Mention[] = [
  { what: 'that Docker is the problem (the word "Docker")', pattern: /docker/i },
  {
    what: 'what to do about it (start or open Docker)',
    pattern: /\b(start|open|launch|run)\b/i,
  },
];

export function portInUseMentions(port: number): Mention[] {
  return [
    {
      what: `which port is in use (${String(port)})`,
      pattern: new RegExp(`\\b${String(port)}\\b`),
    },
    { what: 'that the port is in use or taken', pattern: /\b(in use|used|taken|busy|occupied)\b/i },
  ];
}

export const loginMentions: Mention[] = [
  {
    what: 'that the registry login is the problem (the words "log in" or "login")',
    pattern: /log ?in/i,
  },
  { what: 'the registry to log in to (ghcr.io)', pattern: /ghcr\.io/ },
  { what: 'the command that logs in ("docker login")', pattern: /docker login/ },
];
