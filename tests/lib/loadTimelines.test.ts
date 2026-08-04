// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  loadTimelines,
  personSlug,
  buildPeopleIndex,
  buildTagIndex,
} from '../../src/lib/loadTimelines';
import type { Timeline } from '../../src/lib/parse';

let dir: string;

const doc = (title: string, updated: string) =>
  [
    title,
    '',
    'Created: 2020-01-01',
    `Updated: ${updated}`,
    'Tags: politics, technology',
    '',
    'PART ONE: RECORDED HISTORY',
    'A. B.',
    '',
    'PART TWO: ALTERNATE HISTORY',
    'C. D.',
    '',
  ].join('\n');

beforeAll(() => {
  // Silence load() console noise.
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});

  dir = mkdtempSync(join(tmpdir(), 'ah-load-test-'));
  // Sort ordering derives from each file's in-file Updated date field.
  writeFileSync(join(dir, 'old.txt'), doc('Old One', '2020-01-01'));
  writeFileSync(join(dir, 'new.txt'), doc('New One', '2024-01-01'));
  writeFileSync(join(dir, 'ignore.md'), 'not a timeline');
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe('loadTimelines', () => {
  it('sorts most-recently-updated first', () => {
    const { timelines } = loadTimelines(dir);
    expect(timelines.map((t) => t.slug)).toEqual(['new', 'old']);
  });

  it('only loads .txt files', () => {
    const { timelines } = loadTimelines(dir);
    expect(timelines.length).toBe(2);
  });

  it('projects the search index shape', () => {
    const { index } = loadTimelines(dir);
    expect(index[0]).toMatchObject({ slug: 'new', title: 'New One' });
    expect(typeof index[0].modified).toBe('number');
    expect(index[0].text).toContain('New One');
    expect(index[0].text).toContain('A. B.');
    expect(index[0].text).toContain('C. D.');
    expect(index[0].tags).toEqual(['politics', 'technology']);
  });

  it('wraps per-file parse errors', () => {
    const bad = mkdtempSync(join(tmpdir(), 'ah-load-bad-'));
    writeFileSync(join(bad, 'broken.txt'), 'Title\n\nPART ONE: RECORDED HISTORY\nX.\n');
    expect(() => loadTimelines(bad)).toThrow(/Failed to load broken\.txt/);
    rmSync(bad, { recursive: true, force: true });
  });
});

describe('personSlug', () => {
  it('merges accented and ASCII spellings', () => {
    expect(personSlug('Slobodan Milošević')).toBe(personSlug('Slobodan Milosevic'));
  });

  it('folds đ via the explicit map, not NFD strip', () => {
    expect(personSlug('Karađorđe')).toBe('karadjordje');
  });

  it('slugifies plain names', () => {
    expect(personSlug('Nikola Tesla')).toBe('nikola-tesla');
  });
});

describe('buildPeopleIndex', () => {
  const mk = (slug: string, title: string, figures: Timeline['figures']): Timeline =>
    ({ slug, title, figures } as Timeline);

  it('dedupes people across timelines by fold key and sorts by name', () => {
    const people = buildPeopleIndex([
      mk('a', 'Alpha', [{ name: 'Nikola Tesla', desc: 'inventor' }]),
      mk('b', 'Beta', [
        { name: 'Nikola Tesla', desc: 'engineer' },
        { name: 'Slobodan Milošević', desc: 'politician' },
      ]),
      mk('c', 'Gamma', [{ name: 'Slobodan Milosevic', desc: 'leader' }]),
    ]);
    // Display name is the first-seen original name (proper case + diacritics),
    // while the slug stays the folded merge key.
    expect(people.map((p) => p.name)).toEqual(['Nikola Tesla', 'Slobodan Milošević']);
    expect(people.map((p) => p.slug)).toEqual(['nikola-tesla', 'slobodan-milosevic']);
    const tesla = people.find((p) => p.slug === 'nikola-tesla')!;
    expect(tesla.timelines).toEqual([
      { slug: 'a', title: 'Alpha', desc: 'inventor' },
      { slug: 'b', title: 'Beta', desc: 'engineer' },
    ]);
  });

  it('handles null figures and de-dupes a person repeated in one file', () => {
    const people = buildPeopleIndex([
      mk('a', 'Alpha', null),
      mk('b', 'Beta', [
        { name: 'Nikola Tesla', desc: 'x' },
        { name: 'Nikola Tesla', desc: 'y' },
      ]),
    ]);
    expect(people).toHaveLength(1);
    expect(people[0].timelines).toEqual([{ slug: 'b', title: 'Beta', desc: 'x' }]);
  });
});

describe('buildTagIndex', () => {
  const mk = (slug: string, title: string, tags: Timeline['tags']): Timeline =>
    ({ slug, title, tags, modified: new Date('2026-07-17T00:00:00Z') } as Timeline);

  it('groups timelines by tag and follows localized name order', () => {
    const tags = buildTagIndex([
      mk('a', 'Alpha', ['technology', 'politics']),
      mk('b', 'Beta', ['politics']),
    ], 'en');

    expect(tags).toEqual([
      {
        id: 'politics',
        slug: 'politics',
        name: 'Politics',
        timelines: [
          {
            slug: 'a',
            title: 'Alpha',
            modified: 1784246400000,
            tags: ['technology', 'politics'],
          },
          {
            slug: 'b',
            title: 'Beta',
            modified: 1784246400000,
            tags: ['politics'],
          },
        ],
      },
      {
        id: 'technology',
        slug: 'technology',
        name: 'Technology',
        timelines: [{
          slug: 'a',
          title: 'Alpha',
          modified: 1784246400000,
          tags: ['technology', 'politics'],
        }],
      },
    ]);
  });

  it('uses localized names and slugs', () => {
    expect(buildTagIndex([mk('a', 'Alfa', ['society'])], 'sr')).toEqual([
      {
        id: 'society',
        slug: 'drustvo',
        name: 'Društvo',
        timelines: [{
          slug: 'a',
          title: 'Alfa',
          modified: 1784246400000,
          tags: ['society'],
        }],
      },
    ]);
  });

  it('tags a sub-category entry with its localized parent name, right after the parent', () => {
    const tags = buildTagIndex([mk('a', 'Masa', ['sports', 'formula-1'])], 'sr');
    expect(tags.map((tag) => [tag.id, tag.slug, tag.name, tag.parentName])).toEqual([
      ['sports', 'sport', 'Sport', undefined],
      ['formula-1', 'formula-1', 'Formula 1', 'Sport'],
    ]);
    expect('parentName' in tags[0]).toBe(false);
  });
});
