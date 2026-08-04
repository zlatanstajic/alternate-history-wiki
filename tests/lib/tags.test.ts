import { describe, expect, it } from 'vitest';
import {
  MAX_SUB_TAGS,
  TAG_IDS,
  isSubTagId,
  isTagId,
  subTagIds,
  subTagIdsByName,
  tagLabel,
  tagSlug,
  tagIdFromSlug,
  tagIdsByName,
  tagParent,
  tagPath,
  topLevelTagIdsByName,
} from '../../src/lib/tags';

describe('tags', () => {
  it('exposes the controlled canonical vocabulary', () => {
    expect(TAG_IDS).toEqual([
      'politics',
      'war',
      'diplomacy',
      'technology',
      'science',
      'culture',
      'society',
      'economy',
      'religion',
      'space',
      'sports',
      'revolution',
      'motogp',
      'formula-1',
      'football',
      'basketball',
      'tennis',
    ]);
  });

  it('distinguishes sport sub-categories from top-level tags', () => {
    expect(isSubTagId('formula-1')).toBe(true);
    expect(isSubTagId('sports')).toBe(false);
    expect(tagParent('formula-1')).toBe('sports');
    expect(tagParent('sports')).toBeNull();
    expect(subTagIds('sports', 'en')).toEqual([
      'basketball',
      'football',
      'formula-1',
      'motogp',
      'tennis',
    ]);
    expect(subTagIds('politics', 'en')).toEqual([]);
    expect(MAX_SUB_TAGS).toBe(2);
  });

  it('nests sub-category URL segments under their parent', () => {
    expect(tagPath('society', 'en')).toEqual(['society']);
    expect(tagPath('sports', 'sr')).toEqual(['sport']);
    expect(tagPath('formula-1', 'en')).toEqual(['sports', 'formula-1']);
    expect(tagPath('basketball', 'sr')).toEqual(['sport', 'kosarka']);
  });

  it('omits sub-categories from the top-level ordering', () => {
    expect(topLevelTagIdsByName('en')).toHaveLength(12);
    expect(topLevelTagIdsByName('en').some(isSubTagId)).toBe(false);
  });

  it('lists every sub-category by localized name for the filter control', () => {
    expect(subTagIdsByName('en')).toEqual([
      'basketball',
      'football',
      'formula-1',
      'motogp',
      'tennis',
    ]);
    expect(subTagIdsByName('sr').map((id) => tagLabel(id, 'sr'))).toEqual([
      'Formula 1',
      'Fudbal',
      'Košarka',
      'MotoGP',
      'Tenis',
    ]);
    expect(subTagIdsByName('en').every(isSubTagId)).toBe(true);
  });

  it('validates canonical IDs', () => {
    expect(isTagId('politics')).toBe(true);
    expect(isTagId('Politics')).toBe(false);
    expect(isTagId('unknown')).toBe(false);
  });

  it('returns localized labels and URL-safe localized slugs', () => {
    expect(tagLabel('society', 'en')).toBe('Society');
    expect(tagLabel('society', 'sr')).toBe('Društvo');
    expect(tagSlug('society', 'en')).toBe('society');
    expect(tagSlug('society', 'sr')).toBe('drustvo');
  });

  it('orders canonical IDs by localized display name, sub-categories after Sports', () => {
    expect(tagIdsByName('en').map((id) => tagLabel(id, 'en'))).toEqual([
      'Culture',
      'Diplomacy',
      'Economy',
      'Politics',
      'Religion',
      'Revolution',
      'Science',
      'Society',
      'Space',
      'Sports',
      'Basketball',
      'Football',
      'Formula 1',
      'MotoGP',
      'Tennis',
      'Technology',
      'War',
    ]);
    expect(tagIdsByName('sr').map((id) => tagLabel(id, 'sr'))).toEqual([
      'Diplomatija',
      'Društvo',
      'Ekonomija',
      'Kultura',
      'Nauka',
      'Politika',
      'Rat',
      'Religija',
      'Revolucija',
      'Sport',
      'Formula 1',
      'Fudbal',
      'Košarka',
      'MotoGP',
      'Tenis',
      'Svemir',
      'Tehnologija',
    ]);
  });

  it('reverse-resolves localized slugs to canonical IDs', () => {
    expect(tagIdFromSlug('society', 'en')).toBe('society');
    expect(tagIdFromSlug('drustvo', 'sr')).toBe('society');
    expect(tagIdFromSlug('society', 'sr')).toBeNull();
    expect(tagIdFromSlug('unknown', 'en')).toBeNull();
  });
});
