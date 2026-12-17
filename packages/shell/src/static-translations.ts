// The pages the shell draws itself (the error page) can appear before the translation system
// is up, or because it failed to start. So their words are read straight from the framework's
// own translation files, for the language the page would start in, with no overrides.
//
// Every element with a `data-i18n` attribute has its text replaced by that key's translation
// once the file has loaded. Until then, or if it cannot be loaded, the English text stays.
import { detectLanguage, translationFiles } from './language.ts';

let loaded: Promise<Record<string, string>> | undefined;

async function loadTranslations(): Promise<Record<string, string>> {
  const language = detectLanguage();
  if (language === undefined || language === '') return {};
  for (const file of translationFiles(language)) {
    try {
      const json = (await import(
        /* webpackMode: "lazy" */ `@openmrs/esm-translations/translations/${file}.json`
      )) as { default?: Record<string, string> } & Record<string, string>;
      return json.default ?? json;
    } catch {
      // Try the next file.
    }
  }
  return {};
}

export function translateStaticPage(root: ParentNode): void {
  const elements = Array.from(root.querySelectorAll<HTMLElement>('[data-i18n]'));
  if (elements.length === 0) return;
  loaded ??= loadTranslations();
  void loaded.then((translations) => {
    for (const element of elements) {
      const key = element.dataset['i18n'];
      const text = key === undefined ? undefined : translations[key];
      if (text) element.textContent = text;
    }
  });
}
