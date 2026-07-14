import { describe, it, expect } from 'vitest';
import { en, sr, dictionaries, intlLocale } from '../../src/i18n/strings';

describe('strings', () => {
  it('sr has every en key (parity)', () => {
    expect(Object.keys(sr).sort()).toEqual(Object.keys(en).sort());
  });

  it('exposes both dictionaries and intl locales', () => {
    expect(dictionaries.en).toBe(en);
    expect(dictionaries.sr).toBe(sr);
    expect(intlLocale).toEqual({ en: 'en', sr: 'sr-Latn' });
  });
});
