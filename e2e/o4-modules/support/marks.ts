// The mark each o4-modules test carries. A test whose id is on e2e/o4-modules/pending.json checks
// something the slice did not build: it carries @piece and @o4-modules-pending, so check:quick
// leaves it out and `CHECK_O4_MODULES_ONLY=pending npm run check:o4-modules` runs it. Once the
// builder's pull request deletes its entry, it carries its own mark. The test itself is never
// edited to move it. (The same way as e2e/seam/support/marks.ts.)
import { readFileSync } from 'node:fs';
import path from 'node:path';

interface PendingEntry {
  id: string;
}

const pendingIds = new Set(
  (
    JSON.parse(readFileSync(path.join(import.meta.dirname, '..', 'pending.json'), 'utf8')) as {
      pending: PendingEntry[];
    }
  ).pending.map((entry) => entry.id),
);

export type Mark = '@quick' | '@piece';

/** The tags of a test: its own mark, or the pending pair while its id is on the list. */
export function marks(id: string, own: Mark): { tag: string[] } {
  return pendingIds.has(id) ? { tag: ['@piece', '@o4-modules-pending'] } : { tag: [own] };
}

export function isPending(id: string): boolean {
  return pendingIds.has(id);
}

export function pendingList(): string[] {
  return [...pendingIds];
}
