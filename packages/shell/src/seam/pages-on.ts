// Which pages are on at an address (specs/o4-seam.md, rule 1). Pure: no browser, no framework,
// no imports. O4's page switch (pages.tsx) decides with these functions and nothing else, and
// the checks call them with the build report's lists.
//
// An address here is the part after the app's own (after "/openmrs/spa/"): "home",
// "patient/abc/chart?x=1#y". A leading slash is allowed and changes nothing.

/** A page as the build report's `pages` lists it: what its module declared, and nothing more. */
export interface PageEntry {
  module: string;
  component: string;
  /** "Begins with this text" (a string), or always / never (true / false). */
  route?: string | boolean;
  /** A pattern, matched against the path of the address (no "?" part, no "#" part). */
  routeRegex?: string;
  /** The id of the place on the page it is drawn in. */
  place: string;
  /** The feature flag it is behind, when it is behind one. */
  flag?: string;
}

/** An O4 route as the build report's `o4Routes` lists it. Only `path` is read. */
export interface RouteEntry {
  path: string;
}

/** The place a page is drawn in when its module names none. */
export const pagesArea = 'omrs-apps-container';

/** The modules' pages as the build has them: each module's routes.json, by module name. */
export function pageList(registry: Record<string, unknown>): PageEntry[] {
  const modules = Object.keys(registry).sort((a, b) => a.localeCompare(b, 'en'));
  return modules.flatMap((module) => {
    const pages = (registry[module] as { pages?: unknown } | null | undefined)?.pages;
    if (!Array.isArray(pages)) return [];
    return pages.flatMap((declared: unknown): PageEntry[] => {
      if (typeof declared !== 'object' || declared === null) return [];
      const page = declared as Record<string, unknown>;
      if (typeof page['component'] !== 'string') return [];
      const route = page['route'];
      return [
        {
          module,
          component: page['component'],
          ...(typeof route === 'string' || typeof route === 'boolean' ? { route } : {}),
          ...(typeof page['routeRegex'] === 'string' ? { routeRegex: page['routeRegex'] } : {}),
          place: typeof page['containerDomId'] === 'string' ? page['containerDomId'] : pagesArea,
          ...(typeof page['featureFlag'] === 'string' ? { flag: page['featureFlag'] } : {}),
        },
      ];
    });
  });
}

interface Parts {
  /** Without a leading slash, without the "?" part and the "#" part. */
  path: string;
  /** "" or "#...". */
  hash: string;
}

function partsOf(address: string): Parts {
  const hashAt = address.indexOf('#');
  const hash = hashAt === -1 ? '' : address.slice(hashAt);
  const beforeHash = hashAt === -1 ? address : address.slice(0, hashAt);
  const queryAt = beforeHash.indexOf('?');
  const path = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt);
  return { path: path.replace(/^\/+/, ''), hash };
}

const escaped = (text: string): string => text.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&');

/** "Begins with this text": the address is this, or anything below it; capitals ignored. */
function beginsWith(route: string): RegExp {
  const source = route
    .replace(/^\/+/, '')
    .split('/')
    .map((part) => (part.startsWith(':') ? '[^/]+' : escaped(part)))
    .join('/');
  const open = source === '' || source.endsWith('/');
  return new RegExp(open ? `^${source}.*$` : `^${source}(/.*)?(#.*)?$`, 'i');
}

/**
 * Has this page an address of its own? It has when it is drawn in the pages area and its rule
 * is a text or a pattern. A page that is always on has none, and neither has a page drawn in
 * another place (the top bar, whose pattern is "everywhere but the login page").
 */
export function hasOwnAddress(page: PageEntry): boolean {
  if (page.place !== pagesArea) return false;
  return (
    typeof page.route === 'string' || (page.route === undefined && page.routeRegex !== undefined)
  );
}

/** Is this one page on at the address, given which flags are on? */
export function pageIsOn(
  page: PageEntry,
  address: string,
  flagIsOn: (flag: string) => boolean,
): boolean {
  if (page.flag !== undefined && !flagIsOn(page.flag)) return false;
  const { path, hash } = partsOf(address);
  if (typeof page.route === 'string') return beginsWith(page.route).test(path + hash);
  if (typeof page.route === 'boolean') return page.route;
  if (page.routeRegex !== undefined) return new RegExp(page.routeRegex).test(path);
  return false;
}

/**
 * Is this O4 route on at the address? Its path is matched part by part, capitals ignored:
 * ":name" stands for any one part, and a last part "*" for anything below.
 */
export function routeIsOn(route: RouteEntry, address: string): boolean {
  const split = (text: string): string[] => text.split('/').filter((part) => part !== '');
  const wanted = split(route.path);
  const given = split(partsOf(address).path);
  const open = wanted.at(-1) === '*';
  if (open) wanted.pop();
  if (given.length < wanted.length || (!open && given.length !== wanted.length)) return false;
  return wanted.every(
    (part, index) => part.startsWith(':') || part.toLowerCase() === given[index]?.toLowerCase(),
  );
}

export interface PagesOn<P extends PageEntry = PageEntry, R extends RouteEntry = RouteEntry> {
  /** The pages that are on, in the list's order. */
  pages: P[];
  /** The O4 routes that are on, in the list's order. */
  o4Routes: R[];
  /** True exactly when no O4 route and no page with an address of its own is on. */
  noPage: boolean;
}

/**
 * The spec's one function: given the build report's lists, an address and the flags that are
 * on, the pages that are on, and whether the address has no page.
 */
export function pagesOn<P extends PageEntry, R extends RouteEntry>(
  site: { pages: readonly P[]; o4Routes?: readonly R[] },
  address: string,
  flagsOn: readonly string[] = [],
): PagesOn<P, R> {
  const pages = site.pages.filter((page) =>
    pageIsOn(page, address, (flag) => flagsOn.includes(flag)),
  );
  const o4Routes = (site.o4Routes ?? []).filter((route) => routeIsOn(route, address));
  return { pages, o4Routes, noPage: o4Routes.length === 0 && !pages.some(hasOwnAddress) };
}
