// The page O4 serves: one HTML file, written here, not taken from O3's app shell.
//
// What the page holds (specs/o4-shell-stage-2.md, section A):
//  - its language (the site's default, written twice on the top element), title, tab icon,
//    screen-size line for phones and tablets and the one stylesheet;
//  - the two small data tags O3's framework reads when it starts: an empty import map (nothing
//    is joined in the browser) and the routes registry of the modules compiled into this build;
//  - the nine named areas O3's stylesheet and O3's modules look for, by their exact names;
//  - a spinner, drawn from the first moment, which the shell takes away when start-up ends.
//
// A pure function, so it can be unit tested.

export interface PageOptions {
  title: string;
  locale: string;
  /** The address the built files are served under, without a trailing slash. */
  publicPath: string;
  /** The compiled stylesheet's file name. */
  cssFile: string;
  /** Tags the bundler plugins add to the head (the "install as app" file) and the end of the body. */
  headTags: string;
  bodyTags: string;
  /** The routes registry, written into the page for the framework to read. */
  routes: Record<string, unknown>;
}

function escapeText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** JSON for a script tag: no string inside can close the tag it sits in. */
function inlineJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** The named areas, in the order O3's page has them, with the element each is. */
export const areas: { tag: 'div'; attribute: 'class' | 'id'; name: string }[] = [
  { tag: 'div', attribute: 'class', name: 'omrs-toasts-container' },
  { tag: 'div', attribute: 'class', name: 'omrs-inline-notifications-container' },
  { tag: 'div', attribute: 'class', name: 'omrs-actionable-notifications-container' },
  { tag: 'div', attribute: 'class', name: 'omrs-snackbars-container' },
  { tag: 'div', attribute: 'class', name: 'omrs-modals-container' },
  { tag: 'div', attribute: 'id', name: 'omrs-left-nav-container' },
  { tag: 'div', attribute: 'id', name: 'omrs-workspaces-container' },
  { tag: 'div', attribute: 'id', name: 'omrs-top-nav-app-container' },
  { tag: 'div', attribute: 'id', name: 'omrs-apps-container' },
];

/** The spinner, in the same Carbon markup the framework's own spinner has. */
const spinner = [
  '<div class="omrs-loading-spinner" id="o4-spinner">',
  '<div class="cds--loading cds--loading--small" role="status" aria-live="assertive">',
  '<svg class="cds--loading__svg" viewBox="0 0 100 100"><title>Loading</title>',
  '<circle class="cds--loading__background" cx="50%" cy="50%" r="42"></circle>',
  '<circle class="cds--loading__stroke" cx="50%" cy="50%" r="42"></circle>',
  '</svg></div></div>',
].join('');

export function pageHtml(options: PageOptions): string {
  const base = options.publicPath;
  const locale = escapeText(options.locale);
  const lines = [
    '<!DOCTYPE html>',
    `<html lang="${locale}" data-default-lang="${locale}">`,
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeText(options.title)}</title>`,
    `<link rel="shortcut icon" type="image/x-icon" href="${base}/favicon.ico">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<link rel="stylesheet" href="${base}/${options.cssFile}">`,
    `<script type="systemjs-importmap">${inlineJson({ imports: {} })}</script>`,
    `<script type="openmrs-routes">${inlineJson({ routes: options.routes })}</script>`,
    options.headTags,
    '</head>',
    '<body>',
    ...areas.map(({ tag, attribute, name }) => `<${tag} ${attribute}="${name}"></${tag}>`),
    spinner,
    options.bodyTags,
    '</body>',
    '</html>',
    '',
  ];
  return lines.join('\n');
}
