/* global URL */
// The second module's set-up: it leaves a file beside itself that says it was run.
import { writeFileSync } from 'node:fs';

writeFileSync(new URL('./was-run.txt', import.meta.url), 'the made-up second set-up was run\n');
