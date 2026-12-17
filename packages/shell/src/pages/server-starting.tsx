// B13: the "server is starting up" page, shown while the backend is still running its first-time
// set-up. The site's logo, a spinner, an explanation that changes its wording after 30 minutes,
// and a link to the set-up progress.
import { Link, Loading, Tile } from '@carbon/react';
import {
  getConfig,
  getCoreTranslation,
  interpolateUrl,
  makeUrl,
  type StyleguideConfig,
} from '@openmrs/esm-framework/src/internal';
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

/** How long the server may take to start before the page says it is taking longer than usual. */
export const slowStartupMillis = 30 * 60 * 1000;

function ServerStartingPage({ logo }: { logo: StyleguideConfig['logo'] }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSlow(true);
    }, slowStartupMillis);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  return (
    <Tile className="omrs-server-starting__tile">
      {logo?.src ? (
        <img className="omrs-server-starting__logo" alt={logo.alt} src={interpolateUrl(logo.src)} />
      ) : (
        <svg role="img" className="omrs-server-starting__logo">
          <title>OpenMRS</title>
          <use href="#omrs-logo-full-color" />
        </svg>
      )}
      <Loading withOverlay={false} description={getCoreTranslation('waitingForServer')} />
      <div className="omrs-server-starting__text" aria-live="polite">
        <h1>{getCoreTranslation('serverStartingUp')}</h1>
        <p>
          {getCoreTranslation(slow ? 'serverStartingUpSlowExplainer' : 'serverStartingUpExplainer')}
        </p>
      </div>
      <Link href={makeUrl('/initialsetup')}>{getCoreTranslation('viewSetupProgress')}</Link>
    </Tile>
  );
}

/**
 * Draws the page and returns a function that takes it away. It needs the styleguide's settings
 * and the translations, so it is only drawn once the app has booted.
 */
export function renderServerStartingPage(): () => void {
  const container = document.createElement('div');
  container.className = 'omrs-server-starting';
  document.body.appendChild(container);
  const root = createRoot(container);
  let removed = false;
  void getConfig<StyleguideConfig>('@openmrs/esm-styleguide').then(({ logo }) => {
    if (!removed) root.render(<ServerStartingPage logo={logo} />);
  });
  return () => {
    removed = true;
    root.unmount();
    container.remove();
  };
}
