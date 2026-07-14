import { readFileSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

export type Locale = 'en' | 'sr';

// Section markers per locale. paraAfter/tldrAfter/figuresAfter read these.
export interface MarkerSet {
  partOne: string;
  partTwo: string;
  figures: string;
  tldr: string;
  all: string[]; // markers that terminate a paragraph section
}

const MARKER_SETS: Record<Locale, MarkerSet> = {
  en: {
    partOne: 'PART ONE: RECORDED HISTORY',
    partTwo: 'PART TWO: ALTERNATE HISTORY',
    figures: 'NOTABLE FIGURES',
    tldr: 'TL;DR',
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
 * Parses a single .txt file into a Timeline object.
 * Preserves created/modified dates from filesystem.
 */
export function parse(file: string, srcDir: string, locale: Locale = 'en'): Timeline {
  const filePath = join(srcDir, file);
  const raw = readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const m = MARKER_SETS[locale];

  const title = (lines.find((l) => l.trim() !== '') || '').trim();
  if (!title) throw new Error(`${file}: empty file`);

  const stat = statSync(filePath);

  return {
    slug: basename(file, '.txt'),
    title,
    tldr: tldrAfter(lines, m.tldr),
    figures: figuresAfter(lines, m.figures),
    partOne: paraAfter(lines, m.partOne, m.all, file),
    partTwo: paraAfter(lines, m.partTwo, m.all, file),
    created: stat.birthtime,
    modified: stat.mtime,
  };
}
