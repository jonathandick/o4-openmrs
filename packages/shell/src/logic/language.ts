// Names of translation files. Plain functions.

/**
 * The translation files to try for a language, best first. Files are named with an underscore
 * (`pt_BR`), so the language `pt-BR` is read from `pt_BR`, then from `pt`.
 */
export function translationFiles(language: string): string[] {
  const parts = language.split(/[-_]/);
  return [...new Set([language.replace('-', '_'), parts[0] ?? language])];
}

/** The name of a translation file for the text of one module: `pt-BR` is read from `pt_BR`. */
export function moduleTranslationFile(language: string): string {
  return language.includes('-') ? language.replace('-', '_') : language;
}
