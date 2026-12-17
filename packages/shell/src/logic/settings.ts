// Plain checks of the site's settings, with nothing of the page in them.

/** The app's address with exactly one slash at its end. */
export function withTrailingSlash(address: string): string {
  return address.endsWith('/') ? address : `${address}/`;
}

/** What is wrong with the site's settings, in plain words (empty when nothing is). */
export function missingSettings(settings: { apiUrl?: string; spaPath?: string }): string[] {
  const problems: string[] = [];
  if (!settings.apiUrl) {
    problems.push(
      "The site's settings have no backend address (apiUrl), so the application cannot talk to the backend.",
    );
  }
  if (!settings.spaPath) {
    problems.push(
      "The site's settings have no app address (spaPath), so the application cannot make its addresses.",
    );
  }
  return problems;
}
