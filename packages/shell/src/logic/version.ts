// The site's version, as the login page and the top bar show it. A plain function.

/** What the page shows as the site's version, from the module list's own version. */
export function applicationVersionOf(
  listed: string | undefined,
  localBuild: boolean,
  translate: (key: string) => string,
): string | undefined {
  if (listed === undefined || listed.trim().length === 0) return undefined;
  if (listed === 'prerelease') return translate(localBuild ? 'localVersion' : 'prereleaseVersion');
  return listed;
}
