import { describe, it, expect } from 'vitest';
import {
  en,
  sr,
  dictionaries,
  intlLocale,
  pluralForm,
  timelineCountKey,
  tagDescriptionKey,
} from '../../src/i18n/strings';

describe('strings', () => {
  it('sr has every en key (parity)', () => {
    expect(Object.keys(sr).sort()).toEqual(Object.keys(en).sort());
  });

  it('new meta-description keys are non-empty in both locales', () => {
    const keys = [
      'metaDescriptionHome',
      'metaDescriptionTimelines',
      'metaDescriptionPeople',
      'personMetaDescription',
      'metaDescriptionTags',
      'tagMetaDescription',
    ] as const;
    for (const k of keys) {
      expect(en[k].length).toBeGreaterThan(0);
      expect(sr[k].length).toBeGreaterThan(0);
    }
    expect(en.personMetaDescription).toContain('{count}');
    expect(sr.personMetaDescription).toContain('{count}');
    expect(en.tagMetaDescription).toContain('{tag}');
    expect(en.tagMetaDescription).toContain('{count}');
    expect(sr.tagMetaDescription).toContain('{tag}');
  });

  it('exposes both dictionaries and intl locales', () => {
    expect(dictionaries.en).toBe(en);
    expect(dictionaries.sr).toBe(sr);
    expect(intlLocale).toEqual({ en: 'en', sr: 'sr-Latn' });
  });
});

describe('plural selection', () => {
  it('selects the three Serbian forms on the last digits', () => {
    // one: n % 10 === 1 (except the …11 teens)
    for (const n of [1, 21, 31, 101, 121]) expect(pluralForm('sr', n)).toBe('one');
    // few: n % 10 in 2–4 (except the …12–14 teens)
    for (const n of [2, 3, 4, 22, 23, 24, 102, 104]) expect(pluralForm('sr', n)).toBe('few');
    // many: 5–9, 0, and the teen exceptions 11–14 / 111–114
    for (const n of [0, 5, 6, 7, 8, 9, 10, 25, 100]) expect(pluralForm('sr', n)).toBe('many');
    for (const n of [11, 12, 13, 14, 111, 112, 113, 114]) expect(pluralForm('sr', n)).toBe('many');
  });

  it('only distinguishes one from many in English', () => {
    expect(pluralForm('en', 1)).toBe('one');
    for (const n of [0, 2, 3, 5, 11, 21, 22]) expect(pluralForm('en', n)).toBe('many');
  });

  it('maps counts to the count-label key per locale', () => {
    expect(timelineCountKey('sr', 1)).toBe('oneTimeline');
    expect(timelineCountKey('sr', 3)).toBe('fewTimelines');
    expect(timelineCountKey('sr', 5)).toBe('manyTimelines');
    expect(timelineCountKey('sr', 13)).toBe('manyTimelines');
    expect(timelineCountKey('en', 1)).toBe('oneTimeline');
    expect(timelineCountKey('en', 3)).toBe('manyTimelines');
  });

  it('gives Serbian a distinct count label per bucket', () => {
    const label = (n: number) => sr[timelineCountKey('sr', n)].replace('{count}', String(n));
    expect(label(1)).toBe('1 hronologija');
    expect(label(3)).toBe('3 hronologije');
    expect(label(5)).toBe('5 hronologija');
    expect(label(13)).toBe('13 hronologija');
  });

  it('maps counts to the tag-description key per locale', () => {
    expect(tagDescriptionKey('sr', 1)).toBe('tagMetaDescriptionOne');
    expect(tagDescriptionKey('sr', 3)).toBe('tagMetaDescriptionFew');
    expect(tagDescriptionKey('sr', 5)).toBe('tagMetaDescription');
    expect(tagDescriptionKey('sr', 12)).toBe('tagMetaDescription');
    expect(tagDescriptionKey('en', 1)).toBe('tagMetaDescriptionOne');
    expect(tagDescriptionKey('en', 2)).toBe('tagMetaDescription');
  });

  it('uses the accusative after the Serbian imperative "Istražite"', () => {
    // The bare label keeps `hronologija` at 1; this sentence needs `hronologiju`.
    expect(sr[tagDescriptionKey('sr', 1)]).toContain('{count} hronologiju');
    expect(sr[tagDescriptionKey('sr', 3)]).toContain('{count} hronologije');
    expect(sr[tagDescriptionKey('sr', 5)]).toContain('{count} hronologija');
    for (const n of [1, 3, 5]) {
      expect(sr[tagDescriptionKey('sr', n)]).toContain('{tag}');
      expect(en[tagDescriptionKey('en', n)]).toContain('{tag}');
    }
  });
});
