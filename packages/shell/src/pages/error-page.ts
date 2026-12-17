// A4: the error page. "Application Error", a Reload button, the error's text and a button that
// copies it. Its words are translated into the user's language even when the translation system
// itself failed to start (see static-translations.ts).
import { translateStaticPage } from '../static-translations.ts';
import { el, svg } from './dom.ts';

const copiedForMillis = 2000;

function copyButton(message: HTMLElement): HTMLElement {
  const button = el(
    'button',
    {
      class:
        'cds--copy-btn cds--btn cds--btn--sm cds--layout--size-sm cds--btn--primary cds--btn--icon-only',
      type: 'button',
    },
    el(
      'span',
      { class: 'cds--visually-hidden', 'data-i18n': 'copyToClipboard' },
      'Copy to clipboard',
    ),
    svg(
      'svg',
      {
        focusable: 'false',
        fill: 'currentColor',
        width: '16',
        height: '16',
        viewBox: '0 0 32 32',
        'aria-hidden': 'true',
        class: 'cds--snippet__icon',
      },
      svg('path', {
        d: 'M28,10V28H10V10H28m0-2H10a2,2,0,0,0-2,2V28a2,2,0,0,0,2,2H28a2,2,0,0,0,2-2V10a2,2,0,0,0-2-2Z',
      }),
      svg('path', { d: 'M4,18H2V4A2,2,0,0,1,4,2H18V4H4Z' }),
    ),
  );
  const popover = el(
    'span',
    {
      class:
        'cds--popover-container cds--popover--caret cds--popover--high-contrast cds--popover--bottom cds--tooltip cds--icon-tooltip',
    },
    button,
    el(
      'span',
      { class: 'cds--popover', 'aria-hidden': 'true' },
      el(
        'span',
        { class: 'cds--popover-content cds--tooltip-content', 'data-i18n': 'copied' },
        'Copied!',
      ),
      el('span', { class: 'cds--popover-caret' }),
    ),
  );
  button.addEventListener('click', () => {
    window.copyText(message);
    popover.classList.add('cds--popover--open');
    setTimeout(() => {
      popover.classList.remove('cds--popover--open');
    }, copiedForMillis);
  });
  return popover;
}

/** Draws the error page over the app and returns a function that takes it away again. */
export function renderErrorPage(error?: Error): () => void {
  const message = el('code', { 'data-var': 'message' });
  message.textContent = error?.message || 'No additional information available.';
  const reload = el(
    'button',
    { class: 'cds--btn cds--btn--primary', 'data-i18n': 'reload' },
    'Reload',
  );
  reload.addEventListener('click', () => {
    location.reload();
  });
  const snippet = el(
    'div',
    { class: 'cds--snippet cds--snippet--multi cds--snippet--wraptext' },
    el(
      'div',
      {
        tabindex: '0',
        class: 'cds--snippet-container',
        role: 'textbox',
        'aria-readonly': 'true',
        'aria-multiline': 'true',
        'aria-label': 'Code Snippet Text',
        style: 'max-height: 240px; min-height: 48px',
      },
      el('pre', {}, message),
    ),
    el(
      'div',
      { class: 'cds--layout-constraint--size__default-md cds--layout-constraint--size__max-lg' },
      copyButton(message),
    ),
  );
  const page = el(
    'div',
    { class: 'omrs-app-error' },
    el(
      'div',
      { class: 'omrs-app-error__card' },
      el('h1', { 'data-i18n': 'applicationError' }, 'Application Error'),
      el(
        'p',
        { 'data-i18n': 'somethingWentWrongTryReloading' },
        'Something went wrong. Please try reloading.',
      ),
      el(
        'p',
        { 'data-i18n': 'contactAdministratorIfIssuePersists' },
        'Contact your system administrator if the problem persists.',
      ),
      el('div', { id: 'buttons' }, reload),
      snippet,
    ),
  );
  translateStaticPage(page);
  document.body.appendChild(page);
  return () => {
    page.remove();
  };
}
