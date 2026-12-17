import { describe, expect, it } from 'vitest';
import { areas, pageHtml } from './o4-page.ts';

const html = pageHtml({
  title: 'My <clinic> & "co"',
  locale: 'fr',
  publicPath: '/openmrs/spa',
  cssFile: 'openmrs.abc.css',
  headTags: '<link rel="manifest" href="/openmrs/spa/manifest.json">',
  bodyTags: '<script src="/openmrs/spa/openmrs.js"></script>',
  routes: { '@x/mod': { note: '</script><b>' } },
});

describe('the page', () => {
  it('has the site language twice, on the top element', () => {
    expect(html).toContain('<html lang="fr" data-default-lang="fr">');
  });

  it('has the title, with nothing in it that could be read as a tag', () => {
    expect(html).toContain('<title>My &lt;clinic&gt; &amp; &quot;co&quot;</title>');
  });

  it('has the tab icon, the screen-size line and the one stylesheet', () => {
    expect(html).toContain(
      '<link rel="shortcut icon" type="image/x-icon" href="/openmrs/spa/favicon.ico">',
    );
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
    expect(html.match(/rel="stylesheet"/g)).toHaveLength(1);
  });

  it('has the nine named areas, once each', () => {
    expect(areas).toHaveLength(9);
    for (const { attribute, name } of areas) {
      expect(html.split(`${attribute}="${name}"`)).toHaveLength(2);
    }
  });

  it('has the spinner before the script that takes it away', () => {
    expect(html.indexOf('id="o4-spinner"')).toBeLessThan(html.indexOf('<script src='));
  });

  it('has the areas before the script that fills them', () => {
    expect(html.indexOf('omrs-apps-container')).toBeLessThan(html.indexOf('<script src='));
  });

  it('has an empty import map and the routes, which cannot close their own tag', () => {
    expect(html).toContain('<script type="systemjs-importmap">{"imports":{}}</script>');
    const routes = /<script type="openmrs-routes">(.*)<\/script>/.exec(html)?.[1] ?? '';
    expect(routes).not.toContain('</script>');
    expect(JSON.parse(routes)).toEqual({ routes: { '@x/mod': { note: '</script><b>' } } });
  });

  it('puts the plugins head tags in the head and body tags at the end of the body', () => {
    expect(html.indexOf('rel="manifest"')).toBeLessThan(html.indexOf('</head>'));
    expect(html.indexOf('openmrs.js')).toBeGreaterThan(html.indexOf('<body>'));
  });
});
