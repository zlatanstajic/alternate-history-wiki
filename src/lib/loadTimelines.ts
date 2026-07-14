import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parse, Timeline, Locale } from './parse';
import { getFileDates } from './fileDates';

export interface SearchIndexEntry {
  slug: string;
  title: string;
  text: string; // raw unescaped search corpus
  modified: number; // timestamp ms
}

export interface PersonIndexEntry {
  slug: string;
  name: string;
  timelines: { slug: string; title: string; desc: string }[];
}

// Serbian latin letters that don't decompose under NFD (đ/Đ have no combining
// form), so map them explicitly before the NFD strip or they'd be deleted.
const FOLD_MAP: Record<string, string> = {
  đ: 'dj', ž: 'z', š: 's', č: 'c', ć: 'c',
  Đ: 'DJ', Ž: 'Z', Š: 'S', Č: 'C', Ć: 'C',
};

/** Fold a person name to an ASCII slug that is also its display name and merge key. */
export function personSlug(name: string): string {
  return name
    .replace(/[đžščćĐŽŠČĆ]/g, (ch) => FOLD_MAP[ch])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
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

/**
 * Load and parse all timelines from histories folder,
 * attach filesystem dates, sort by modified desc.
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
      // Attach filesystem dates
      const fileDates = getFileDates(file, srcDir);
      timeline.created = fileDates.created;
      timeline.modified = fileDates.modified;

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
  }));

  console.log(`  ✓ Loaded ${timelines.length} timelines, sorted by modification date`);

  return { timelines, index };
}
