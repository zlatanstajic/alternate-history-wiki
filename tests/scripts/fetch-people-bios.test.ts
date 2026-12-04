// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { fetchPortraitCredit } from '../../scripts/fetch-people-bios';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIO_LICENSE, BIO_LICENSE_URL, validImageAttribution } from '../../src/lib/wikimedia';

afterEach(() => vi.unstubAllGlobals());

const portrait = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${name}.jpg`;

it('fetches file metadata once for a portrait shared across locales', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ query: { pages: { 1: {
    imageinfo: [{ descriptionurl: 'https://commons.wikimedia.org/wiki/File:Shared.jpg', extmetadata: {
      Artist: { value: '<a>Photographer</a>' }, LicenseShortName: { value: 'CC BY 4.0' },
      LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' },
    } }],
  } } } }) });
  vi.stubGlobal('fetch', fetch);
  const first = await fetchPortraitCredit(portrait('Shared'));
  expect(first?.author).toBe('Photographer');
  expect(await fetchPortraitCredit(portrait('Shared'))).toEqual(first);
  expect(fetch).toHaveBeenCalledTimes(1);
  const url = fetch.mock.calls[0][0] as URL;
  expect(url.hostname).toBe('commons.wikimedia.org');
  expect(url.searchParams.get('titles')).toBe('File:Shared.jpg');
  expect(url.searchParams.get('iiprop')).toBe('extmetadata|url');
});

it('does not fetch missing or unsupported portrait URLs', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  expect(await fetchPortraitCredit(null)).toBeNull();
  expect(await fetchPortraitCredit('https://example.com/portrait.jpg')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
});

it('withholds files with no metadata without inventing a license', async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ query: { pages: { '-1': {} } } }) });
  vi.stubGlobal('fetch', fetch);
  expect(await fetchPortraitCredit(portrait('Missing'))).toBeNull();
});

it.each([
  [{ ok: false, status: 503 }, /HTTP 503/],
  [{ ok: true, json: async () => ({ error: { info: 'Rate limited' } }) }, /Rate limited/],
  [{ ok: true, json: async () => ({}) }, /Malformed image metadata/],
])('fails explicitly on metadata service errors (%j)', async (response, message) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
  await expect(fetchPortraitCredit(portrait('Error'))).rejects.toThrow(message);
});

it('keeps source and licensing metadata in every committed biography', () => {
  for (const lang of ['en', 'sr']) {
    const dir = fileURLToPath(new URL(`../../data/people/${lang}/`, import.meta.url));
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
      const bio = JSON.parse(readFileSync(join(dir, file), 'utf8'));
      expect(bio.bioLicense, `${lang}/${file}`).toBe(BIO_LICENSE);
      expect(bio.bioLicenseUrl, `${lang}/${file}`).toBe(BIO_LICENSE_URL);
      expect(bio.bioModified, `${lang}/${file}`).toBe(lang === 'sr');
      expect(bio.imageAttribution === null || validImageAttribution(bio.imageAttribution), `${lang}/${file}`).toBe(true);
    }
  }
});
