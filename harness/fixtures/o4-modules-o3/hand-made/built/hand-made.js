// Check fixture: an O3 module written by hand. See package.json beside built/ and
// harness/fixtures/README.md. O3's app loads this file as a script, finds the container under the
// module's name with its marks turned into "_", hands it the libraries the app shares, and asks it
// for "./start". Nothing here is built.
/* global window */
(function () {
  const moduleName = '@o4-fixtures/made-up-module';
  let shared;

  /** A library the O3 app shares: any version it has (it shares one). */
  async function library(name) {
    const versions = Object.values(shared[name] ?? {});
    if (versions.length === 0) throw new Error(`hand-made: the app shares no ${name}`);
    return (await versions[0].get())();
  }

  async function start() {
    const React = await library('react');
    const framework = await library('@openmrs/esm-framework');
    const router = await library('react-router-dom');
    const h = React.createElement;

    framework.defineConfigSchema(moduleName, {
      madeUpSetting: {
        _type: framework.Type.String,
        _default: 'the made-up setting as shipped',
        _description: 'A setting with no meaning, shown on the page.',
      },
    });

    function User() {
      const [name, setName] = React.useState();
      React.useEffect(() => {
        framework.openmrsFetch('/ws/rest/v1/session').then((answer) => {
          setName(answer.data.user.person.display);
        });
      }, []);
      return name === undefined
        ? h('p', { 'data-made-up-module-user-state': 'loading' }, 'Reading who is logged in')
        : h('p', { 'data-made-up-module-user': name }, `Logged in as: ${name}`);
    }

    function Screen() {
      const { madeUpSetting } = framework.useConfig();
      return h(
        'main',
        { 'data-made-up-module-screen': '', className: 'omrs-main-content' },
        h('h1', null, 'Made-up module'),
        h(User),
        h('p', { 'data-made-up-module-setting': madeUpSetting }, `Setting: ${madeUpSetting}`),
      );
    }

    function Place() {
      const { place } = router.useParams();
      return h(
        'main',
        { 'data-made-up-module-place': place, className: 'omrs-main-content' },
        h('h1', null, 'Made-up place'),
        h(
          router.Link,
          { 'data-made-up-module-place-link': '', to: '/made-up-module/places/second-place' },
          'Go to the second place',
        ),
      );
    }

    // The checks' planted fault 19 takes this router out (e2e/o4-modules/support/o3.ts).
    const withRouter = true;

    function Root() {
      if (!withRouter) {
        return window.location.pathname.includes('/places/') ? h(Place) : h(Screen);
      }
      return h(
        router.BrowserRouter,
        { basename: window.getOpenmrsSpaBase().replace(/\/$/, '') },
        h(
          router.Routes,
          null,
          h(router.Route, { path: '/made-up-module', element: h(Screen) }),
          h(router.Route, { path: '/made-up-module/places/:place', element: h(Place) }),
        ),
      );
    }

    function HelpEntry() {
      return h(
        framework.ConfigurableLink,
        { 'data-made-up-module-help-entry': '', to: '${openmrsSpaBase}/made-up-module' },
        'Made-up module',
      );
    }

    return {
      root: framework.getSyncLifecycle(Root, { featureName: 'made-up-module', moduleName }),
      helpEntry: framework.getSyncLifecycle(HelpEntry, {
        featureName: 'made-up-help-entry',
        moduleName,
      }),
    };
  }

  let started;
  window[moduleName.replace(/[/\-@]/g, '_')] = {
    init(scope) {
      shared = scope;
    },
    async get(name) {
      if (name !== './start') throw new Error(`hand-made: there is no ${name}`);
      started ??= start();
      const module = await started;
      return () => module;
    },
  };
})();
