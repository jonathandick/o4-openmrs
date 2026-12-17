// B19: the translation system, and C4: keeping the page's language and direction up to date.
//
// How it works (specs/o4-shell-stage-2.md, "Translations"):
//  - the system is published as the page-wide value `i18next`, which seven framework and module
//    packages read;
//  - texts load only when first needed: the framework's own, then each module's from that
//    module's translation files;
//  - a site's overrides from its config files are laid over them: for the framework's own
//    texts, for a module, and for one extension in one slot.
import {
  getExtensionConfigFromStore,
  getExtensionsConfigStore,
  getTranslationOverrides,
  importDynamic,
  registerTranslationNamespace,
} from '@openmrs/esm-framework/src/internal';
import i18next, { type BackendModule } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { detectionOptions } from './language.ts';
import { moduleTranslationFile } from './logic/language.ts';
import {
  mergeInto,
  splitNamespace,
  withOverrides,
  type Overrides,
  type Texts,
} from './logic/translations.ts';

/** The name of the translation namespace the framework's own texts are in. */
export const coreNamespace = 'core';

/**
 * Extensions whose texts were read while the extension was not yet on the page, so they miss
 * the extension's own overrides. Once the extension is on the page, the overrides are added.
 */
const waiting = new Map<string, { slot: string; extension: string; languages: Set<string> }>();

function applyWaitingOverrides(
  state: ReturnType<ReturnType<typeof getExtensionsConfigStore>['getState']>,
): void {
  for (const [namespace, entry] of waiting) {
    const found = getExtensionConfigFromStore(state, entry.slot, entry.extension);
    if (!found.loaded || !found.config) continue;
    const own = (found.config['Translation overrides'] ?? {}) as Overrides;
    for (const language of entry.languages) {
      const layer = own[language];
      if (layer) window.i18next.addResourceBundle(language, namespace, layer, true, true);
    }
    waiting.delete(namespace);
  }
}

interface TranslationModule {
  importTranslation?: (file: string) => Promise<Texts>;
}

function importTexts(module: TranslationModule, name: string, language: string): Promise<Texts> {
  if (typeof module.importTranslation !== 'function') {
    throw new Error(`Module ${name} does not export an importTranslation function`);
  }
  if (!language) return Promise.resolve({});
  const promise = module.importTranslation(`./${moduleTranslationFile(language)}.json`);
  if (!(promise instanceof Promise)) {
    throw new Error(
      `Module ${name} exports an importTranslation function that does not return a promise. Did you forget to set require.context mode to 'lazy'?`,
    );
  }
  return promise;
}

async function readCore(language: string): Promise<Texts> {
  const [json, [overrides]] = await Promise.all([
    import(
      /* webpackMode: "lazy" */ `@openmrs/esm-translations/translations/${language}.json`
    ) as Promise<{
      default?: Texts;
    }>,
    getTranslationOverrides(coreNamespace),
  ]);
  const texts = json.default ?? {};
  const own = overrides?.[language];
  return own === undefined ? texts : mergeInto(texts, own);
}

async function readModule(namespace: string, language: string): Promise<Texts> {
  const { module: name, slot, extension } = splitNamespace(namespace);
  const loaded = await importDynamic<TranslationModule>(name);
  const forExtension = slot !== undefined && extension !== undefined;
  const mountedAtRead = forExtension
    ? getExtensionConfigFromStore(getExtensionsConfigStore().getState(), slot, extension).loaded
    : true;
  const [file, overrides] = await Promise.allSettled([
    importTexts(loaded, name, language),
    getTranslationOverrides(name, slot, extension),
  ]);
  // A module with no file for this language still gets the overrides a config file gives it.
  let texts: Texts = file.status === 'fulfilled' ? file.value : {};
  const layers = overrides.status === 'fulfilled' ? overrides.value : [];
  const first = layers[0];
  if (forExtension) {
    // The module's own texts, with its top-level overrides, are also kept for the module alone.
    const firstOwn = first?.[language];
    const alone = firstOwn === undefined ? texts : mergeInto(texts, firstOwn);
    window.i18next.addResourceBundle(language, name, alone, true, false);
  }
  texts = withOverrides(texts, layers, language);
  if (forExtension && !mountedAtRead) {
    const entry = waiting.get(namespace);
    if (entry) entry.languages.add(language);
    else waiting.set(namespace, { slot, extension, languages: new Set([language]) });
    // The extension may have appeared while its texts were being read.
    applyWaitingOverrides(getExtensionsConfigStore().getState());
  }
  return texts;
}

const backend: BackendModule = {
  type: 'backend',
  init() {
    // Nothing to set up: texts are read when asked for.
  },
  read(language, namespace, callback) {
    if (namespace === 'translation') {
      callback(
        new Error(
          'texts are read for a module or for the framework, not for the default namespace',
        ),
        null,
      );
    } else if (namespace === undefined || language === undefined) {
      callback(new Error(), null);
    } else {
      const reading =
        namespace === coreNamespace ? readCore(language) : readModule(namespace, language);
      reading.then(
        (texts) => {
          callback(null, texts);
        },
        (error: unknown) => {
          callback(error instanceof Error ? error : new Error(String(error)), null);
        },
      );
    }
  },
};

/** B19. If it fails, the caller reports it and the app starts in English. */
export function setUpTranslations(): Promise<unknown> {
  registerTranslationNamespace(coreNamespace);
  Object.defineProperty(window, 'i18next', {
    value: i18next,
    writable: false,
    configurable: false,
  });
  getExtensionsConfigStore().subscribe(applyWaitingOverrides);
  return i18next
    .use(LanguageDetector)
    .use(backend)
    .use(initReactI18next)
    .init({ detection: detectionOptions, fallbackLng: 'en', nsSeparator: false });
}

/**
 * C4: watches the page's language. The framework sets it from the user's own language at login
 * and when the user picks another; when it changes, the whole app switches language and, for
 * right-to-left languages, direction.
 */
export function watchPageLanguage(): void {
  new MutationObserver(() => {
    i18next.changeLanguage().catch((error: unknown) => {
      console.error('The page language changed, but the new language could not be loaded', error);
    });
  }).observe(document.documentElement, { attributeFilter: ['lang'], attributes: true });
  i18next.on('languageChanged', () => {
    document.documentElement.setAttribute('dir', i18next.dir());
  });
}
