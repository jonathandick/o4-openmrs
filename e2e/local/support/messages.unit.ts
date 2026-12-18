// Unit tests for reading what the script prints. Made-up output only.
import { describe, expect, test } from 'vitest';
import {
  asShown,
  dockerNotRunningMentions,
  lastLineCount,
  loginMentions,
  mentionsDuration,
  missingFromLastLines,
  plainMessageMaxLines,
  plainMessageProblems,
  portInUseMentions,
} from './messages.js';

const goodEnd = [
  'O4:  http://localhost:8040/openmrs/spa',
  'O3:  http://localhost:8030/openmrs/spa',
  'Log in as admin / Admin123',
  'Ready in 4 min 12 s',
].join('\n');

describe('missingFromLastLines (scenario 1)', { tags: ['quick'] }, () => {
  test('nothing missing from a complete ending', () => {
    expect(missingFromLastLines(`building...\n${goodEnd}\n`)).toEqual([]);
  });

  test('each missing thing is named', () => {
    expect(missingFromLastLines('done')).toHaveLength(5);
    const noO3 = goodEnd.replace('http://localhost:8030/openmrs/spa', '');
    expect(missingFromLastLines(noO3)).toEqual([
      'the O3 address http://localhost:8030/openmrs/spa',
    ]);
    const noTime = goodEnd.replace('Ready in 4 min 12 s', 'Ready');
    expect(missingFromLastLines(noTime)).toEqual([
      'the time it took (a number with seconds or minutes)',
    ]);
    const noPassword = goodEnd.replace('Admin123', '(the demo password)');
    expect(missingFromLastLines(noPassword)).toEqual(['the password "Admin123"']);
  });

  test('"administrator" is not the login name', () => {
    const text = goodEnd.replace('admin / Admin123', 'administrator, password Admin123');
    expect(missingFromLastLines(text)).toEqual(['the login name "admin"']);
  });

  test('what scrolled away before the last lines does not count', () => {
    const noise = Array.from({ length: lastLineCount }, (_, i) => `step ${String(i)}`).join('\n');
    expect(missingFromLastLines(`${goodEnd}\n${noise}`).length).toBeGreaterThan(0);
  });

  test('colour codes and blank lines are ignored', () => {
    const coloured = goodEnd
      .split('\n')
      .map((line) => `\u001b[32m${line}\u001b[0m\n`)
      .join('\n');
    expect(missingFromLastLines(coloured)).toEqual([]);
  });
});

describe('mentionsDuration', { tags: ['quick'] }, () => {
  test.each(['took 252 s', '4 min 12 s', '4m12s', '3.5 minutes', 'in 12 seconds', 'time: 4:12'])(
    'yes: %s',
    (text) => {
      expect(mentionsDuration(text)).toBe(true);
    },
  );
  test.each([
    'http://localhost:8040/openmrs/spa',
    '127.0.0.1:8040 and 127.0.0.1:8030',
    'release 3.8.0',
    'Log in as admin / Admin123',
    '7 modules',
  ])('no: %s', (text) => {
    expect(mentionsDuration(text)).toBe(false);
  });
});

describe('asShown', { tags: ['quick'] }, () => {
  test('a line rewritten with carriage returns shows its last state', () => {
    expect(asShown('waiting 1\rwaiting 2\rready\n')).toBe('ready\n');
  });
});

describe('plainMessageProblems (scenario 10)', { tags: ['quick'] }, () => {
  test('a plain Docker message passes', () => {
    const message = 'Docker is not running. Start Docker Desktop and run this command again.';
    expect(plainMessageProblems(message, dockerNotRunningMentions)).toEqual([]);
  });

  test("docker's raw error alone does not say what to do", () => {
    const raw =
      'Cannot connect to the Docker daemon at unix:///x.sock. Is the docker daemon running?';
    expect(plainMessageProblems(raw, dockerNotRunningMentions)).toHaveLength(1);
  });

  test('the port message must name the port that is in use', () => {
    const message = 'Port 8040 is already in use. Stop whatever uses it and run this again.';
    expect(plainMessageProblems(message, portInUseMentions(8040))).toEqual([]);
    expect(plainMessageProblems(message, portInUseMentions(8030))).toHaveLength(1);
    expect(plainMessageProblems('Port 18040 is in use', portInUseMentions(8040))).toHaveLength(1);
  });

  test('the login message must give the steps', () => {
    const message =
      "You are not logged in to GitHub's container registry. Create a token that may read packages, then run: docker login ghcr.io";
    expect(plainMessageProblems(message, loginMentions)).toEqual([]);
    expect(plainMessageProblems('denied: denied', loginMentions)).toHaveLength(3);
  });

  test('nothing printed, or a long dump, is a problem', () => {
    expect(plainMessageProblems('', [])).toEqual(['The command printed nothing.']);
    const dump = Array.from({ length: plainMessageMaxLines + 1 }, () => 'at docker (x)').join('\n');
    expect(plainMessageProblems(dump, [])).toHaveLength(1);
  });
});
