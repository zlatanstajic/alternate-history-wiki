export const TAG_IDS = [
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
  // Sport sub-categories. Locale-independent IDs like every other tag; they may
  // only appear alongside their parent (`sports`) on a timeline's Tags: line.
  'motogp',
  'formula-1',
  'football',
  'basketball',
  'tennis',
] as const;

export type TagId = (typeof TAG_IDS)[number];
export type TagLocale = 'en' | 'sr';

/** Sub-category ID → its parent top-level ID. Only `sports` has sub-categories. */
const TAG_PARENTS = {
  motogp: 'sports',
  'formula-1': 'sports',
  football: 'sports',
  basketball: 'sports',
  tennis: 'sports',
} as const satisfies Partial<Record<TagId, TagId>>;

export type SubTagId = keyof typeof TAG_PARENTS;

/** Maximum sub-categories a single timeline may carry (see the authoring contract). */
export const MAX_SUB_TAGS = 2;

const TAG_LABELS: Record<TagLocale, Record<TagId, string>> = {
  en: {
    politics: 'Politics',
    war: 'War',
    diplomacy: 'Diplomacy',
    technology: 'Technology',
    science: 'Science',
    culture: 'Culture',
    society: 'Society',
    economy: 'Economy',
    religion: 'Religion',
    space: 'Space',
    sports: 'Sports',
    revolution: 'Revolution',
    motogp: 'MotoGP',
    'formula-1': 'Formula 1',
    football: 'Football',
    basketball: 'Basketball',
    tennis: 'Tennis',
  },
  sr: {
    politics: 'Politika',
    war: 'Rat',
    diplomacy: 'Diplomatija',
    technology: 'Tehnologija',
    science: 'Nauka',
    culture: 'Kultura',
    society: 'Društvo',
    economy: 'Ekonomija',
    religion: 'Religija',
    space: 'Svemir',
    sports: 'Sport',
    revolution: 'Revolucija',
    motogp: 'MotoGP',
    'formula-1': 'Formula 1',
    football: 'Fudbal',
    basketball: 'Košarka',
    tennis: 'Tenis',
  },
};

const TAG_SLUGS: Record<TagLocale, Record<TagId, string>> = {
  en: {
    politics: 'politics',
    war: 'war',
    diplomacy: 'diplomacy',
    technology: 'technology',
    science: 'science',
    culture: 'culture',
    society: 'society',
    economy: 'economy',
    religion: 'religion',
    space: 'space',
    sports: 'sports',
    revolution: 'revolution',
    motogp: 'motogp',
    'formula-1': 'formula-1',
    football: 'football',
    basketball: 'basketball',
    tennis: 'tennis',
  },
  sr: {
    politics: 'politika',
    war: 'rat',
    diplomacy: 'diplomatija',
    technology: 'tehnologija',
    science: 'nauka',
    culture: 'kultura',
    society: 'drustvo',
    economy: 'ekonomija',
    religion: 'religija',
    space: 'svemir',
    sports: 'sport',
    revolution: 'revolucija',
    motogp: 'motogp',
    'formula-1': 'formula-1',
    football: 'fudbal',
    basketball: 'kosarka',
    tennis: 'tenis',
  },
};

const TAG_ID_SET: ReadonlySet<string> = new Set(TAG_IDS);

export function isTagId(value: string): value is TagId {
  return TAG_ID_SET.has(value);
}

export function tagLabel(id: TagId, locale: TagLocale): string {
  return TAG_LABELS[locale][id];
}

export function tagSlug(id: TagId, locale: TagLocale): string {
  return TAG_SLUGS[locale][id];
}

/** True when the ID is a sport sub-category rather than a top-level tag. */
export function isSubTagId(id: TagId): id is SubTagId {
  return id in TAG_PARENTS;
}

/** Parent top-level ID of a sub-category, or null for a top-level tag. */
export function tagParent(id: TagId): TagId | null {
  return isSubTagId(id) ? TAG_PARENTS[id] : null;
}

/**
 * Localized URL segments of a tag BELOW the tags root: `[slug]` for a top-level
 * tag, `[parentSlug, slug]` for a sub-category (which lives nested under its
 * parent, e.g. `/tags/sports/formula-1/`).
 */
export function tagPath(id: TagId, locale: TagLocale): string[] {
  const parent = tagParent(id);
  return parent ? [tagSlug(parent, locale), tagSlug(id, locale)] : [tagSlug(id, locale)];
}

/** Sub-category IDs of a top-level tag, ordered by localized display name. */
export function subTagIds(parent: TagId, locale: TagLocale): TagId[] {
  return sortByName(
    TAG_IDS.filter((id) => tagParent(id) === parent),
    locale
  );
}

function sortByName(ids: readonly TagId[], locale: TagLocale): TagId[] {
  const intlLocale = locale === 'sr' ? 'sr-Latn' : 'en';
  return [...ids].sort((a, b) =>
    tagLabel(a, locale).localeCompare(tagLabel(b, locale), intlLocale)
  );
}

/**
 * Return canonical IDs ordered by their localized display names, sub-categories
 * grouped directly after their parent (Sports, MotoGP, Formula 1, … , Technology).
 */
export function tagIdsByName(locale: TagLocale): TagId[] {
  const topLevel = sortByName(TAG_IDS.filter((id) => !isSubTagId(id)), locale);
  return topLevel.flatMap((id) => [id, ...subTagIds(id, locale)]);
}

/** Every sub-category ID in the vocabulary, ordered by localized display name. */
export function subTagIdsByName(locale: TagLocale): TagId[] {
  return sortByName(TAG_IDS.filter(isSubTagId), locale);
}

/** Return only the top-level canonical IDs, ordered by localized display name. */
export function topLevelTagIdsByName(locale: TagLocale): TagId[] {
  return sortByName(TAG_IDS.filter((id) => !isSubTagId(id)), locale);
}

/** Resolve a localized URL slug back to its locale-independent canonical ID. */
export function tagIdFromSlug(slug: string, locale: TagLocale): TagId | null {
  return TAG_IDS.find((id) => TAG_SLUGS[locale][id] === slug) ?? null;
}
