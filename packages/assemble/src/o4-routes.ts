// O4 routes, the build side (specs/o4-routes.md, "Contract: what the build side provides").
//
// Every refusal here is a plain function whose message names the package. Each one that can be
// decided from the routes.json files is decided before anything is compiled, so a refused build
// writes no page and ends by itself. Nothing in this file reads the disk or runs the bundler.

/** One route of the route table the build gives O4's shell, and the build report's `o4Routes`. */
export interface O4Route {
  path: string;
  package: string;
  component: string;
}

/** An O4 package as the refusals see it: its name and its routes.json. */
export interface O4PackageInput {
  name: string;
  routes: Record<string, unknown>;
}

/** An O3 page of an O3 module, as its routes.json declares it. */
export interface O3Page {
  module: string;
  route?: string;
  routeRegex?: string;
}

/** What O3's own rule says of a route string: is a page claiming it on at this address? */
export type ActiveWhen = (route: string) => (location: { pathname: string }) => boolean;

const plainName = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The routes an O4 package declares. Throws nothing; what is wrong is returned by refusals. */
export function declaredRoutes(pkg: O4PackageInput): { path: string; component: string }[] {
  const list = pkg.routes['o4Routes'];
  if (!Array.isArray(list)) return [];
  return list.flatMap((item: unknown) =>
    isRecord(item) && typeof item['path'] === 'string' && typeof item['component'] === 'string'
      ? [{ path: item['path'], component: item['component'] }]
      : [],
  );
}

/** The route table: module list order, then each routes.json's order. */
export function routeTable(packages: O4PackageInput[]): O4Route[] {
  return packages.flatMap((pkg) =>
    declaredRoutes(pkg).map((route) => ({
      path: route.path,
      package: pkg.name,
      component: route.component,
    })),
  );
}

/** What the page carries for the framework: the routes.json without the key it does not know. */
export function withoutO4Routes(routes: Record<string, unknown>): Record<string, unknown> {
  const rest = { ...routes };
  delete rest['o4Routes'];
  return rest;
}

/** Refusals that need nothing but the package's own routes.json. */
export function packageProblems(pkg: O4PackageInput): string[] {
  const problems: string[] = [];
  if ('pages' in pkg.routes) {
    problems.push(
      `${pkg.name}: its routes.json has the key "pages", which is O3's. An O4 package lists its screens under "o4Routes"`,
    );
  }
  const list = pkg.routes['o4Routes'];
  if (list !== undefined && !Array.isArray(list)) {
    problems.push(`${pkg.name}: "o4Routes" in its routes.json must be a list`);
    return problems;
  }
  (list ?? []).forEach((item: unknown, index: number) => {
    if (
      !isRecord(item) ||
      typeof item['path'] !== 'string' ||
      typeof item['component'] !== 'string'
    ) {
      problems.push(
        `${pkg.name}: o4Routes[${String(index)}] must be { "path": text, "component": text }`,
      );
      return;
    }
    if (item['path'].replace(/^\/+|\/+$/g, '') === '') {
      problems.push(`${pkg.name}: o4Routes[${String(index)}] has an empty path`);
    }
    if (!plainName.test(item['component'])) {
      problems.push(
        `${pkg.name}: its route "${item['path']}" names the component "${item['component']}", which is not a plain JavaScript name`,
      );
    }
  });
  return problems;
}

const changingPart = 'o4-changing-part';
const trim = (text: string): string => text.replace(/^\/+|\/+$/g, '');

/** An address an O4 route can be at: each changing part (`:id`, `*`) made into one word. */
function concreteAddress(route: string): string {
  return trim(route)
    .split('/')
    .map((part) => (part.startsWith(':') || part === '*' ? changingPart : part))
    .join('/');
}

const hasChangingPart = (route: string): boolean =>
  trim(route)
    .split('/')
    .some((part) => part.startsWith(':') || part === '*');

/** Does an O4 path (with changing parts) match the whole of an address, part by part? */
function patternMatches(pattern: string, address: string): boolean {
  const want = trim(pattern).split('/');
  const have = trim(address).split('/');
  return (
    want.every((part, i) =>
      part === '*' ? true : i < have.length && (part.startsWith(':') || part === have[i]),
    ) &&
    (want.includes('*') || want.length === have.length)
  );
}

/** The address nobody could claim: a page that is on here is on at every address. */
export const unclaimedAddress = 'o4-address-nobody-could-claim';

/**
 * The O3 pages that are on at one address only or at some: those that do not claim the address
 * nobody could claim.
 */
export function pagesWithAnAddress(pages: O3Page[], spa: string, activeWhen: ActiveWhen): O3Page[] {
  return pages.filter((page) => !claims(page, unclaimedAddress, spa, activeWhen));
}

function claims(page: O3Page, address: string, spa: string, activeWhen: ActiveWhen): boolean {
  if (page.route !== undefined) {
    return activeWhen(spa + page.route)({ pathname: `${spa}${address}` });
  }
  if (page.routeRegex !== undefined) return new RegExp(page.routeRegex).test(address);
  return false;
}

/**
 * One owner for each address. `spa` is the app's own address with a closing slash. An O4 route
 * is refused when an O3 page (not one that is on every address) claims its address, claims it
 * from its beginning and so the addresses below it, or is the place of its changing part; and
 * when two O4 routes have the same path.
 */
export function overlapProblems(
  packages: O4PackageInput[],
  o3Pages: O3Page[],
  spa: string,
  activeWhen: ActiveWhen,
): string[] {
  const problems: string[] = [];
  const own = pagesWithAnAddress(o3Pages, spa, activeWhen);
  const seen = new Map<string, string>();
  for (const pkg of packages) {
    for (const route of declaredRoutes(pkg)) {
      const address = concreteAddress(route.path);
      for (const page of own) {
        const where =
          page.route !== undefined ? `"${page.route}"` : `the pattern ${page.routeRegex ?? ''}`;
        const same =
          claims(page, address, spa, activeWhen) ||
          (hasChangingPart(route.path) &&
            page.route !== undefined &&
            patternMatches(route.path, concreteAddress(page.route)));
        if (same) {
          problems.push(
            `${pkg.name}: its route "${route.path}" and the page of ${page.module} (${where}) could both claim the same address. Each address needs one owner`,
          );
        }
      }
      const key = trim(route.path);
      const first = seen.get(key);
      if (first !== undefined) {
        problems.push(
          `${pkg.name}: its route "${route.path}" has the same path as a route of ${first}. Each address needs one owner`,
        );
      } else seen.set(key, pkg.name);
    }
  }
  return problems;
}

/** Everything the build can refuse from the routes.json files alone. */
export function refusalsBeforeCompiling(
  packages: O4PackageInput[],
  o3Pages: O3Page[],
  spa: string,
  activeWhen: ActiveWhen,
  comparisonBuild: boolean,
): string[] {
  if (packages.length === 0) return [];
  if (comparisonBuild) {
    return [
      `a comparison build (--real-single-spa) cannot hold O4 packages (${packages
        .map((p) => p.name)
        .join(', ')}): O3's own shell cannot draw them`,
    ];
  }
  return [
    ...packages.flatMap(packageProblems),
    ...overlapProblems(packages, o3Pages, spa, activeWhen),
  ];
}

/**
 * The generated file of one O4 package: the start file passed on whole, and each screen its
 * routes name re-exported by name, once each. The bundler's own strictness then refuses a name
 * the start file does not export. It must be this re-export form: a plain import that is never
 * used is not checked (docs/trials/2026-12-07-missing-screen.md).
 */
export function generatedSource(startFile: string, components: string[]): string {
  const names = [...new Set(components)];
  const lines = [
    '// Generated by o4-assemble. Do not edit. See packages/assemble/src/o4-routes.ts.',
    `export * from ${JSON.stringify(startFile)};`,
  ];
  if (names.length > 0) {
    lines.push(`export { ${names.join(', ')} } from ${JSON.stringify(startFile)};`);
  }
  return `${lines.join('\n')}\n`;
}

/**
 * The bundler's refusal of a name the generated file re-exports, said with the package's name.
 * Returns undefined for any other error.
 */
export function describeMissingScreen(message: string, packageName: string): string | undefined {
  const missing = /export '([^']+)'[^\n]* was not found in '/.exec(message);
  if (missing === null) return undefined;
  return `${packageName}: its routes.json names the component ${String(missing[1])}, which its start file does not export`;
}
