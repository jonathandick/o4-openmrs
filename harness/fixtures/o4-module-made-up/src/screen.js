// The made-up module's screen, at the address `made-up-module`. It shows the logged-in user's
// name, which the module's data folder reads from the backend, and one line worked out by the
// module's clinical function. The screen itself never calls the backend. It asks O3's framework
// for the left menu the way O3's home page does (`useLeftNav`), so the same menu is beside it.
//
// Two lines for amendment 1 of specs/o4-modules.md: the module's setting (as shipped, or as a
// site's settings file gives it), and whether the backend has the made-up thing the module's
// set-up script adds (looked up by name through the data folder).
/* global window */
import React, { Component, Suspense, useEffect, useState } from 'react';
import { useConfig, useLeftNav } from '@openmrs/esm-framework';
import { useTranslation } from 'react-i18next';
import { ageInYears } from './clinical/age.js';
import { madeUpThing } from './data/made-up-thing.js';
import { loggedInUserName } from './data/session.js';

const h = React.createElement;

/** Keeps the setting's line from stopping the rest of the screen: it says what went wrong. */
class SettingPart extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return h('p', { 'data-made-up-module-setting-state': 'failed' }, 'Setting: not available');
    }
    return h(
      Suspense,
      { fallback: h('p', { 'data-made-up-module-setting-state': 'loading' }, 'Setting: loading') },
      this.props.children,
    );
  }
}

function Setting() {
  const config = useConfig();
  const value = String(config.madeUpSetting);
  return h('p', { 'data-made-up-module-setting': value }, `Setting: ${value}`);
}

function Thing() {
  const [thing, setThing] = useState({ state: 'loading' });
  useEffect(() => {
    let shown = true;
    madeUpThing().then(
      (name) => {
        if (shown) setThing(name === undefined ? { state: 'missing' } : { state: 'found', name });
      },
      () => {
        if (shown) setThing({ state: 'failed' });
      },
    );
    return () => {
      shown = false;
    };
  }, []);
  return thing.state === 'found'
    ? h(
        'p',
        { 'data-made-up-module-thing': thing.name },
        `Made-up thing in the backend: ${thing.name}`,
      )
    : h(
        'p',
        { 'data-made-up-module-thing-state': thing.state },
        `Made-up thing in the backend: ${thing.state}`,
      );
}

/** A made-up date of birth, for the clinical function's line. */
const bornOn = '2000-01-01';

export function MadeUpScreen() {
  const { t } = useTranslation();
  const [user, setUser] = useState({ state: 'loading' });
  useLeftNav({ name: 'homepage-dashboard-slot', basePath: window.spaBase });

  useEffect(() => {
    let shown = true;
    loggedInUserName().then(
      (name) => {
        if (shown) setUser({ state: 'read', name });
      },
      () => {
        if (shown) setUser({ state: 'failed' });
      },
    );
    return () => {
      shown = false;
    };
  }, []);

  return h(
    'main',
    {
      'data-made-up-module-screen': '',
      className: 'omrs-main-content',
      style: { padding: '1rem 2rem' },
    },
    h('h1', null, t('madeUpTitle', 'Made-up module')),
    user.state === 'read'
      ? h(
          'p',
          { 'data-made-up-module-user': user.name },
          `${t('madeUpLoggedInAs', 'Logged in as')}: ${user.name}`,
        )
      : h(
          'p',
          { 'data-made-up-module-user-state': user.state },
          user.state === 'loading'
            ? t('madeUpLoading', 'Reading who is logged in')
            : t('madeUpFailed', 'Who is logged in could not be read'),
        ),
    h(
      'p',
      { 'data-made-up-module-age': '' },
      `${t('madeUpAge', 'A person born on 1 January 2000 is this many years old today')}: ${String(ageInYears(bornOn, new Date()))}`,
    ),
    h(SettingPart, null, h(Setting)),
    h(Thing),
  );
}
