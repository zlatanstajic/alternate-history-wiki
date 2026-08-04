import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse, Timeline, Locale } from './parse';
import { personSlug } from './personSlug';
import type { PersonBio } from './peopleBios';
import { tagIdsByName, tagLabel, tagParent, tagSlug } from './tags';
import type { TagId } from './tags';

export { personSlug } from './personSlug';

export interface SearchIndexEntry {
  slug: string;
  title: string;
  text: string; // raw unescaped search corpus
  modified: number; // timestamp ms
  tags: TagId[];
}

export interface PersonIndexEntry {
  slug: string;
  name: string;
  timelines: { slug: string; title: string; desc: string }[];
  bio?: PersonBio;
}

export interface TagIndexEntry {
  id: TagId;
  slug: string;
  name: string;
  /** Parent tag's localized name for a sub-category; absent on top-level tags. */
  parentName?: string;
  timelines: Pick<SearchIndexEntry, 'slug' | 'title' | 'modified' | 'tags'>[];
}

/** Build the deduped people index from parsed timelines' NOTABLE FIGURES. */
export function buildPeopleIndex(timelines: Timeline[]): PersonIndexEntry[] {
  const map = new Map<string, PersonIndexEntry>();
  for (const t of timelines) {
    for (const fig of t.figures ?? []) {
      const slug = personSlug(fig.name);
      let entry = map.get(slug);
      if (!entry) {
        entry = { slug, name: fig.name, timelines: [] };
        map.set(slug, entry);
      }
      if (!entry.timelines.some((e) => e.slug === t.slug)) {
        entry.timelines.push({ slug: t.slug, title: t.title, desc: fig.desc });
      }
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Build the tag index from parsed timelines in localized name order. */
export function buildTagIndex(timelines: Timeline[], locale: Locale): TagIndexEntry[] {
  return tagIdsByName(locale).flatMap((id) => {
    const tagged = timelines
      .filter((timeline) => timeline.tags.includes(id))
      .map((timeline) => ({
        slug: timeline.slug,
        title: timeline.title,
        modified: timeline.modified.getTime(),
        tags: timeline.tags,
      }));
    if (!tagged.length) return [];
    const parent = tagParent(id);
    return [{
      id,
      slug: tagSlug(id, locale),
      name: tagLabel(id, locale),
      ...(parent ? { parentName: tagLabel(parent, locale) } : {}),
      timelines: tagged,
    }];
  });
}

/**
 * Load and parse all timelines from data/timelines folder,
 * sort by modified desc (dates come from in-file Created:/Updated: fields).
 */
export function loadTimelines(srcDir: string, locale: Locale = 'en'): {
  timelines: Timeline[];
  index: SearchIndexEntry[];
} {
  const files = readdirSync(srcDir)
    .filter((f) => f.endsWith('.txt'))
    .sort();

  console.log(`  Loading ${files.length} timelines...`);

  const timelines: Timeline[] = [];
  for (const file of files) {
    try {
      const timeline = parse(file, srcDir, locale);
      timelines.push(timeline);
    } catch (e) {
      throw new Error(`Failed to load ${file}: ${(e as Error).message}`);
    }
  }

  // Sort most-recently-updated first
  timelines.sort((a, b) => b.modified.getTime() - a.modified.getTime());

  // Build search index
  const index: SearchIndexEntry[] = timelines.map((t) => ({
    slug: t.slug,
    title: t.title,
    text: `${t.title} ${t.partOne.text} ${t.partTwo.text}`,
    modified: t.modified.getTime(),
    tags: t.tags,
  }));

  console.log(`  ✓ Loaded ${timelines.length} timelines, sorted by modification date`);

  return { timelines, index };
}
