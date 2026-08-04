import { readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { parseDate } from './parseDate';
import { MAX_SUB_TAGS, isSubTagId, isTagId, tagParent } from './tags';
import type { TagId } from './tags';

export type Locale = 'en' | 'sr';

// Section markers per locale. paraAfter/tldrAfter/figuresAfter read these.
// created/updated/tags stay English (structural, never reader-facing) in both locales.
export interface MarkerSet {
  partOne: string;
  partTwo: string;
  figures: string;
  tldr: string;
  created: string;
  updated: string;
  tags: string;
  all: string[]; // markers that terminate a paragraph section
}

const MARKER_SETS: Record<Locale, MarkerSet> = {
  en: {
    partOne: 'PART ONE: RECORDED HISTORY',
    partTwo: 'PART TWO: ALTERNATE HISTORY',
    figures: 'NOTABLE FIGURES',
    tldr: 'TL;DR',
    created: 'Created',
    updated: 'Updated',
    tags: 'Tags',
    all: [
      'PART ONE: RECORDED HISTORY',
      'PART TWO: ALTERNATE HISTORY',
      'NOTABLE FIGURES',
    ],
  },
  sr: {
    partOne: 'PRVI DEO: ZAPISANA ISTORIJA',
    partTwo: 'DRUGI DEO: ALTERNATIVNA ISTORIJA',
    figures: 'ZNAČAJNE LIČNOSTI',
    tldr: 'TL;DR',
    created: 'Created',
    updated: 'Updated',
    tags: 'Tags',
    all: [
      'PRVI DEO: ZAPISANA ISTORIJA',
      'DRUGI DEO: ALTERNATIVNA ISTORIJA',
      'ZNAČAJNE LIČNOSTI',
    ],
  },
};

export interface ParaContent {
  text: string; // raw unescaped text for search
  blocks: string[]; // paragraph blocks, one per 3-sentence group
}

export interface Figure {
  name: string;
  desc: string;
}

export interface Timeline {
  slug: string;
  title: string;
  tldr: string | null;
  figures: Figure[] | null;
  partOne: ParaContent;
  partTwo: ParaContent;
  created: Date;
  modified: Date;
  tags: TagId[];
}

/**
 * Extracts raw unescaped lines and renders paragraph blocks.
 * Groups sentences into 3-sentence blocks.
 */
function paraAfter(lines: string[], marker: string, allMarkers: string[], file: string): ParaContent {
  const i = lines.findIndex((l) => l.trim() === marker);
  if (i === -1) throw new Error(`${file}: missing marker "${marker}"`);

  const out: string[] = [];
  for (const l of lines.slice(i + 1)) {
    const t = l.trim();
    if (allMarkers.includes(t)) break;
    if (t) out.push(t);
  }
  if (!out.length) throw new Error(`${file}: no paragraph after "${marker}"`);

  const rawText = out.join(' ');
  // \p{Lu} covers Serbian Latin capitals (Č/Ć/Š/Ž/Đ) in addition to ASCII.
  const sentences = out.flatMap((line) =>
    line.split(/(?<=[.!?])\s+(?=[\p{Lu}(])/u)
  );

  const blocks: string[] = [];
  for (let j = 0; j < sentences.length; j += 3) {
    blocks.push(sentences.slice(j, j + 3).join(' '));
  }

  return { text: rawText, blocks };
}

/**
 * Extracts optional TL;DR section.
 */
function tldrAfter(lines: string[], marker: string): string | null {
  const i = lines.findIndex((l) => l.trim() === marker);
  if (i === -1) return null;

  const out: string[] = [];
  for (const l of lines.slice(i + 1)) {
    const t = l.trim();
    if (!t) {
      if (out.length) break; // blank after content ends the section
      continue;
    }
    out.push(t);
  }
  return out.length ? out.join(' ') : null;
}

/**
 * Extracts optional NOTABLE FIGURES section.
 * Splits each line on the first space-dash-space (hyphen, en-dash, or em-dash).
 */
function figuresAfter(lines: string[], marker: string): Figure[] | null {
  const i = lines.findIndex((l) => l.trim() === marker);
  if (i === -1) return null;

  const out: Figure[] = [];
  for (const l of lines.slice(i + 1)) {
    const t = l.trim();
    if (!t) {
      if (out.length) break; // blank after content ends the section
      continue;
    }
    const m = t.match(/ [-–—] /);
    out.push(
      m
        ? {
            name: t.slice(0, m.index),
            desc: t.slice((m.index || 0) + m[0].length),
          }
        : { name: t, desc: '' }
    );
  }
  return out.length ? out : null;
}

/**
 * Extracts and validates a required `<marker>: YYYY-MM-DD` date header line.
 * Throws a marker-style message when the field is absent; parseDate throws on
 * a malformed value.
 */
function dateField(lines: string[], marker: string, file: string): Date {
  const prefix = `${marker}:`;
  const line = lines.find((l) => l.trim().startsWith(prefix));
  if (!line) throw new Error(`${file}: missing "${marker}" date field`);
  const value = line.trim().slice(prefix.length).trim();
  return parseDate(value, file, marker);
}

/**
 * Enforces the sub-category contract: a sub-category never stands alone, at most
 * MAX_SUB_TAGS of them appear, and they directly follow their parent tag.
 */
function validateSubTags(ids: TagId[], marker: string, file: string): void {
  const subs = ids.filter(isSubTagId);
  if (!subs.length) return;
  if (subs.length > MAX_SUB_TAGS) {
    throw new Error(
      `${file}: "${marker}" field must contain at most ${MAX_SUB_TAGS} sub-category IDs`
    );
  }
  for (const sub of subs) {
    const parent = tagParent(sub)!;
    const parentIndex = ids.indexOf(parent);
    if (parentIndex === -1) {
      throw new Error(`${file}: sub-category tag "${sub}" requires its parent tag "${parent}"`);
    }
    const distance = ids.indexOf(sub) - parentIndex;
    if (distance < 1 || distance > subs.length) {
      throw new Error(
        `${file}: sub-category tag "${sub}" must directly follow its parent tag "${parent}"`
      );
    }
  }
}

/** Extracts and validates the required canonical tag IDs after Updated. */
function tagField(lines: string[], marker: string, afterMarker: string, file: string): TagId[] {
  const prefix = `${marker}:`;
  const matches = lines
    .map((line, index) => ({ index, value: line.trim() }))
    .filter(({ value }) => value.startsWith(prefix));
  if (!matches.length) throw new Error(`${file}: missing "${marker}" field`);
  if (matches.length > 1) throw new Error(`${file}: duplicate "${marker}" field`);

  const afterPrefix = `${afterMarker}:`;
  const afterIndex = lines.findIndex((line) => line.trim().startsWith(afterPrefix));
  if (matches[0].index <= afterIndex) {
    throw new Error(`${file}: "${marker}" field must appear after "${afterMarker}"`);
  }

  const value = matches[0].value.slice(prefix.length).trim();
  if (!value) throw new Error(`${file}: empty "${marker}" field`);

  const ids = value.split(',').map((id) => id.trim());
  const seen = new Set<string>();
  for (const id of ids) {
    if (!isTagId(id)) throw new Error(`${file}: unknown tag ID "${id}"`);
    if (seen.has(id)) throw new Error(`${file}: duplicate tag ID "${id}"`);
    seen.add(id);
  }
  if (ids.length < 2 || ids.length > 4) {
    throw new Error(`${file}: "${marker}" field must contain between 2 and 4 tag IDs`);
  }
  validateSubTags(ids as TagId[], marker, file);
  return ids as TagId[];
}

/**
 * Parses a single .txt file into a Timeline object.
 * created/modified come from in-file Created:/Updated: header fields.
 */
export function parse(file: string, srcDir: string, locale: Locale = 'en'): Timeline {
  const filePath = join(srcDir, file);
  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const m = MARKER_SETS[locale];

  // The first non-empty line that is not metadata is the title, so leading
  // metadata is never mistaken for article content.
  const isMetadata = (t: string) =>
    t.startsWith(`${m.created}:`) ||
    t.startsWith(`${m.updated}:`) ||
    t.startsWith(`${m.tags}:`);
  const title = (lines.find((l) => l.trim() !== '' && !isMetadata(l.trim())) || '').trim();
  if (!title) throw new Error(`${file}: empty file`);

  const created = dateField(lines, m.created, file);
  const modified = dateField(lines, m.updated, file);
  const tags = tagField(lines, m.tags, m.updated, file);
  if (modified < created) {
    console.warn(`${file}: ${m.updated} date is before ${m.created} date`);
  }

  return {
    slug: basename(file, '.txt'),
    title,
    tldr: tldrAfter(lines, m.tldr),
    figures: figuresAfter(lines, m.figures),
    partOne: paraAfter(lines, m.partOne, m.all, file),
    partTwo: paraAfter(lines, m.partTwo, m.all, file),
    created,
    modified,
    tags,
  };
}
