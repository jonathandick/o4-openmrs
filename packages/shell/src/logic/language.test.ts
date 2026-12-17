import { describe, expect, it } from 'vitest';
import { moduleTranslationFile, translationFiles } from './language.ts';

describe('translation file names', () => {
  it('reads pt-BR from pt_BR, then from pt', () => {
    expect(translationFiles('pt-BR')).toEqual(['pt_BR', 'pt']);
  });
  it('reads a plain language from its own file once', () => {
    expect(translationFiles('fr')).toEqual(['fr']);
  });
  it('reads an underscore form as it is', () => {
    expect(translationFiles('pt_BR')).toEqual(['pt_BR', 'pt']);
  });
  it('names a module language file with an underscore', () => {
    expect(moduleTranslationFile('pt-BR')).toBe('pt_BR');
    expect(moduleTranslationFile('en')).toBe('en');
  });
});
