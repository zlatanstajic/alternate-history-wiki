// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { parse } from '../../src/lib/parse';

let dir: string;
const write = (name: string, body: string) => writeFileSync(join(dir, name), body);

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ah-parse-test-'));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

// Two date header lines sit between the title and the first section marker.
const DATES = ['Created: 2026-07-14', 'Updated: 2026-07-17', ''];

const FULL = [
  'The Title',
  '',
  ...DATES,
  'TL;DR',
  'A short summary.',
  '',
  'PART ONE: RECORDED HISTORY',
  'One. Two. Three. Four. Five.',
  '',
  'PART TWO: ALTERNATE HISTORY',
  'Alt one. Alt two.',
  '',
  'NOTABLE FIGURES',
  'Alice - the hero',
  'Bob – the villain',
  'Carol — the sidekick',
  'Dave',
  '',
].join('\n');

describe('parse', () => {
  it('extracts slug, title, and all sections', () => {
    write('full.txt', FULL);
    const t = parse('full.txt', dir);
    expect(t.slug).toBe('full');
    expect(t.title).toBe('The Title');
    expect(t.tldr).toBe('A short summary.');
    expect(t.partOne.blocks.length).toBeGreaterThan(0);
    expect(t.partTwo.blocks.length).toBeGreaterThan(0);
  });

  it('populates created/modified from the in-file date fields as UTC-midnight', () => {
    write('full.txt', FULL);
    const t = parse('full.txt', dir);
    expect(t.created.toISOString()).toBe('2026-07-14T00:00:00.000Z');
    expect(t.modified.toISOString()).toBe('2026-07-17T00:00:00.000Z');
  });

  it('groups sentences into 3-sentence blocks', () => {
    write('full.txt', FULL);
    const t = parse('full.txt', dir);
    // "One. Two. Three. Four. Five." = 5 sentences => 2 blocks (3 + 2)
    expect(t.partOne.blocks.length).toBe(2);
    expect(t.partOne.blocks[0]).toBe('One. Two. Three.');
    expect(t.partOne.blocks[1]).toBe('Four. Five.');
  });

  it('preserves raw text for search', () => {
    write('full.txt', FULL);
    const t = parse('full.txt', dir);
    expect(t.partOne.text).toBe('One. Two. Three. Four. Five.');
  });

  it('splits figures on hyphen, en-dash, and em-dash, with no-dash fallback', () => {
    write('full.txt', FULL);
    const t = parse('full.txt', dir);
    expect(t.figures).toEqual([
      { name: 'Alice', desc: 'the hero' },
      { name: 'Bob', desc: 'the villain' },
      { name: 'Carol', desc: 'the sidekick' },
      { name: 'Dave', desc: '' },
    ]);
  });

  it('returns null tldr/figures when sections absent', () => {
    write('minimal.txt', [
      'Title',
      '',
      ...DATES,
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    const t = parse('minimal.txt', dir);
    expect(t.tldr).toBeNull();
    expect(t.figures).toBeNull();
  });

  it('does not mistake a leading Created: line for the title', () => {
    write('leading.txt', [
      'Created: 2026-07-14',
      'Updated: 2026-07-17',
      '',
      'Real Title',
      '',
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    const t = parse('leading.txt', dir);
    expect(t.title).toBe('Real Title');
  });

  it('warns without throwing when Updated is before Created', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    write('backwards.txt', [
      'Title',
      '',
      'Created: 2026-07-17',
      'Updated: 2026-07-14',
      '',
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    expect(() => parse('backwards.txt', dir)).not.toThrow();
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/Updated date is before Created date/));
    warn.mockRestore();
  });

  it('throws on missing Created date field', () => {
    write('nocreated.txt', [
      'Title',
      '',
      'Updated: 2026-07-17',
      '',
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    expect(() => parse('nocreated.txt', dir)).toThrow(/missing "Created" date field/);
  });

  it('throws on missing Updated date field', () => {
    write('noupdated.txt', [
      'Title',
      '',
      'Created: 2026-07-14',
      '',
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    expect(() => parse('noupdated.txt', dir)).toThrow(/missing "Updated" date field/);
  });

  it('throws on a malformed date value', () => {
    write('baddate.txt', [
      'Title',
      '',
      'Created: 2026-13-40',
      'Updated: 2026-07-17',
      '',
      'PART ONE: RECORDED HISTORY',
      'A. B.',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'C. D.',
      '',
    ].join('\n'));
    expect(() => parse('baddate.txt', dir)).toThrow(/invalid Created date "2026-13-40"/);
  });

  it('throws on missing PART TWO marker', () => {
    write('bad.txt', ['Title', '', ...DATES, 'PART ONE: RECORDED HISTORY', 'Some text.', ''].join('\n'));
    expect(() => parse('bad.txt', dir)).toThrow(/missing marker "PART TWO/);
  });

  it('throws on missing PART ONE marker', () => {
    write('bad2.txt', ['Title', '', ...DATES, 'PART TWO: ALTERNATE HISTORY', 'Some text.', ''].join('\n'));
    expect(() => parse('bad2.txt', dir)).toThrow(/missing marker "PART ONE/);
  });

  it('throws on empty paragraph section', () => {
    write('emptysec.txt', [
      'Title',
      '',
      ...DATES,
      'PART ONE: RECORDED HISTORY',
      '',
      'PART TWO: ALTERNATE HISTORY',
      'X.',
      '',
    ].join('\n'));
    expect(() => parse('emptysec.txt', dir)).toThrow(/no paragraph after "PART ONE/);
  });

  it('throws on empty file', () => {
    write('empty.txt', '   \n\n');
    expect(() => parse('empty.txt', dir)).toThrow(/empty file/);
  });

  it('parses Serbian markers under sr locale', () => {
    write('sr.txt', [
      'Naslov',
      '',
      ...DATES,
      'PRVI DEO: ZAPISANA ISTORIJA',
      'Prva. Druga.',
      '',
      'DRUGI DEO: ALTERNATIVNA ISTORIJA',
      'Treća. Četvrta.',
      '',
    ].join('\n'));
    const t = parse('sr.txt', dir, 'sr');
    expect(t.partOne.blocks.length).toBeGreaterThan(0);
    expect(t.partTwo.blocks.length).toBeGreaterThan(0);
  });
});
