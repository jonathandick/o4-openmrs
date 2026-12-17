// What a site's build tells the shell, once, before it starts: where the backend is, where the
// app is served from, production or development, and the site's config files in order.

export interface ShellSettings {
  /** The backend's address, for example "/openmrs". */
  apiUrl: string;
  /** The app's address, for example "/openmrs/spa". */
  spaPath: string;
  env: string;
  /** The site's config files, in the order they are applied. */
  configUrls: string[];
  /** The seam (specs/o4-seam.md): O4's page switch draws the pages. Not set only in the build as it was before the seam. */
  seam?: boolean;
}

let current: ShellSettings | undefined;

/** Called once by the built page, before `start`. */
export function configure(settings: ShellSettings): void {
  current = settings;
}

export function settings(): ShellSettings {
  if (current === undefined) {
    throw new Error("O4's shell was started before it was given the site's settings");
  }
  return current;
}
