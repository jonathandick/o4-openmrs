// The made-up module's piece: an entry in the help menu (the "?" in the top bar). Choosing it
// opens the module's screen.
import React from 'react';
import { ConfigurableLink } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';

export function MadeUpHelpEntry() {
  const { t } = useTranslation();
  return React.createElement(
    ConfigurableLink,
    {
      'data-made-up-module-help-entry': '',
      to: '${openmrsSpaBase}/made-up-module',
      style: { display: 'block', padding: '0.5rem 1rem' },
    },
    t('madeUpHelpEntry', 'Made-up module'),
  );
}
