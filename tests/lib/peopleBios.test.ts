// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const existsSync = vi.fn();
const readdirSync = vi.fn();
const readFileSync = vi.fn();
vi.mock('node:fs', () => ({
  existsSync: (...a: unknown[]) => existsSync(...a),
  readdirSync: (...a: unknown[]) => readdirSync(...a),
  readFileSync: (...a: unknown[]) => readFileSync(...a),
}));

import { loadPeopleBios, attachBios, PersonBio } from '../../src/lib/peopleBios';
import type { PersonIndexEntry } from '../../src/lib/loadTimelines';

const teslaBio: PersonBio = {
  slug: 'nikola-tesla',
  name: 'Nikola Tesla',
  bio: 'Serbian-American inventor and electrical engineer.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Nikola_Tesla',
  imageUrl: 'https://upload.wikimedia.org/tesla.jpg',
  imageAlt: 'Portrait of Nikola Tesla',
  sourceLang: 'en',
  fetchedAt: '2026-07-16T00:00:00.000Z',
  bioLicense: 'CC BY-SA 4.0',
  bioLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  bioModified: false,
  imageAttribution: {
    author: 'Example photographer', credit: 'Original portrait', license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tesla.jpg',
  },
};

beforeEach(() => {
  existsSync.mockReset();
  readdirSync.mockReset();
  readFileSync.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('loadPeopleBios', () => {
  it('loads valid JSON files keyed by slug', () => {
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['nikola-tesla.json', 'notes.txt']);
    readFileSync.mockReturnValue(JSON.stringify(teslaBio));
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(1);
    expect(bios.get('nikola-tesla')?.name).toBe('Nikola Tesla');
    expect(readFileSync).toHaveBeenCalledWith('/data/people/en/nikola-tesla.json', 'utf8');
  });

  it('returns an empty map when the directory does not exist', () => {
    existsSync.mockReturnValue(false);
    const bios = loadPeopleBios('/data/people/missing');
    expect(bios.size).toBe(0);
    expect(readdirSync).not.toHaveBeenCalled();
  });

  it('skips malformed JSON with a warning and keeps going', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['bad.json', 'nikola-tesla.json']);
    readFileSync
      .mockReturnValueOnce('{not json')
      .mockReturnValueOnce(JSON.stringify(teslaBio));
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(1);
    expect(bios.has('nikola-tesla')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips JSON files missing required string fields', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['odd.json']);
    readFileSync.mockReturnValue(JSON.stringify({ slug: 'x' })); // no bio string
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips a file whose slug does not match its filename stem', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['mark-twain.json']);
    readFileSync.mockReturnValue(JSON.stringify({ ...teslaBio })); // slug 'nikola-tesla' != stem
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips a file whose wikipediaUrl is not an https URL', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['nikola-tesla.json']);
    readFileSync.mockReturnValue(
      JSON.stringify({ ...teslaBio, wikipediaUrl: 'http://en.wikipedia.org/wiki/Nikola_Tesla' })
    );
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips a file whose non-null imageUrl is not an https URL', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['nikola-tesla.json']);
    readFileSync.mockReturnValue(
      JSON.stringify({ ...teslaBio, imageUrl: 'ftp://upload.wikimedia.org/tesla.jpg' })
    );
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(0);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('accepts a null imageUrl', () => {
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['nikola-tesla.json']);
    readFileSync.mockReturnValue(JSON.stringify({ ...teslaBio, imageUrl: null }));
    const bios = loadPeopleBios('/data/people/en');
    expect(bios.size).toBe(1);
    expect(bios.get('nikola-tesla')?.imageUrl).toBeNull();
  });

  it.each([undefined, null, { ...teslaBio.imageAttribution, licenseUrl: 'javascript:alert(1)' }])(
    'keeps biography text but withholds a portrait with missing or unsafe credits (%j)',
    (imageAttribution) => {
      existsSync.mockReturnValue(true);
      readdirSync.mockReturnValue(['nikola-tesla.json']);
      readFileSync.mockReturnValue(JSON.stringify({ ...teslaBio, imageAttribution }));
      const loaded = loadPeopleBios('/data/people/en').get('nikola-tesla');
      expect(loaded?.bio).toBe(teslaBio.bio);
      expect(loaded?.imageUrl).toBeNull();
      expect(loaded?.imageAttribution).toBeNull();
    }
  );

  it('uses the reviewed text license and preserves the modification notice', () => {
    existsSync.mockReturnValue(true);
    readdirSync.mockReturnValue(['nikola-tesla.json']);
    readFileSync.mockReturnValue(JSON.stringify({ ...teslaBio, bioLicenseUrl: 'javascript:alert(1)', bioModified: true }));
    const loaded = loadPeopleBios('/data/people/sr').get('nikola-tesla');
    expect(loaded?.bioLicenseUrl).toBe('https://creativecommons.org/licenses/by-sa/4.0/');
    expect(loaded?.bioModified).toBe(true);
  });
});

describe('attachBios', () => {
  const people: PersonIndexEntry[] = [
    { slug: 'nikola-tesla', name: 'Nikola Tesla', timelines: [] },
    { slug: 'mark-twain', name: 'Mark Twain', timelines: [] },
  ];

  it('attaches bios by slug and leaves unmatched entries untouched', () => {
    const bios = new Map([['nikola-tesla', teslaBio]]);
    const out = attachBios(people, bios);
    expect(out[0].bio).toEqual(teslaBio);
    expect(out[1].bio).toBeUndefined();
    expect('bio' in out[1]).toBe(false);
  });

  it('does not mutate the input entries', () => {
    const bios = new Map([['nikola-tesla', teslaBio]]);
    attachBios(people, bios);
    expect(people[0].bio).toBeUndefined();
  });
});
