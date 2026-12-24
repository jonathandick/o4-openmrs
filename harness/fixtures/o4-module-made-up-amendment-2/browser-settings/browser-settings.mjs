// The made-up module's own browser settings (amendment 2 of specs/o4-modules.md, rule 17 and
// scenario 26): a Playwright settings file, named by `o4Check.browserSettings`. It sets a time zone
// unlike the computer's and unlike the foundation's (Pacific/Chatham, 13 h 45 min ahead of UTC in
// January), a language and a screen size. It brings no way of logging in: the scenarios of the
// copy it goes into need none. A plain object, so that it needs nothing installed to be read.
export default {
  use: {
    timezoneId: 'Pacific/Chatham',
    locale: 'en-NZ',
    viewport: { width: 1360, height: 900 },
  },
};
