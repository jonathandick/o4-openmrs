// After the scenarios, passed or failed: stop what the script started (`down` keeps the
// data, by contract). What stays on the machine is listed in README.md.
import { existsSync } from 'node:fs';
import { cloneDir, giveUpSeconds } from './support/env.js';
import { runLocal, scriptProblem } from './support/run.js';

export default async function globalTeardown(): Promise<void> {
  if (!existsSync(cloneDir) || scriptProblem() !== null) return;
  if (process.env['LOCAL_KEEP_RUNNING'] === '1') {
    console.log(
      'check:local: LOCAL_KEEP_RUNNING=1, so everything is left as the last scenario left it.',
    );
    return;
  }
  console.log('check:local: stopping everything (the data is kept).');
  await runLocal('down', { timeoutSeconds: giveUpSeconds.down }).catch((error: unknown) => {
    console.log(`check:local: could not run down: ${String(error)}`);
  });
}
