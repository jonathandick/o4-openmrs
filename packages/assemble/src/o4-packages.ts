// `--o4-package <name>=<folder>`: O4 packages that replace nothing, added to the site's own
// "o4Packages" (specs/o4-routes.md).
import path from 'node:path';

/** Reads the values of repeated `--o4-package <name>=<folder>` options, folders from the cwd. */
export function parseO4Packages(values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const value of values) {
    const at = value.indexOf('=');
    const name = value.slice(0, at);
    const folder = value.slice(at + 1);
    if (at <= 0 || folder === '') {
      throw new Error(`--o4-package needs <name>=<folder>, not "${value}"`);
    }
    if (name in out) throw new Error(`--o4-package names ${name} twice`);
    out[name] = path.resolve(folder);
  }
  return out;
}
