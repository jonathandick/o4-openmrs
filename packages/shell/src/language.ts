// How the page picks its language, shared by the translation system and by the pages the shell
// draws before that system exists (or when it failed to start).
//
// The order is: `?lang=` in the address, the page's own language, a choice saved in this
// browser, the browser's language. English is the fallback.
import LanguageDetector from 'i18next-browser-languagedetector';

export { moduleTranslationFile, translationFiles } from './logic/language.ts';

export const detectionOptions = {
  order: ['querystring', 'htmlTag', 'localStorage', 'navigator'],
  lookupQuerystring: 'lang',
};

/** The language the page would start in. */
export function detectLanguage(): string | undefined {
  const detected = new LanguageDetector(undefined, detectionOptions).detect();
  return Array.isArray(detected) ? detected[0] : detected;
}
