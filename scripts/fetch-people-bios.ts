/**
 * Manual fetch script (NOT part of `npm run build` or CI): pulls a short bio +
 * portrait thumbnail for every notable figure from the Wikipedia REST summary
 * API and persists it as `data/people/<lang>/<person-slug>.json`. Idempotent —
 * people that already have a JSON file are skipped, so re-runs only fetch new
 * figures. Run with `npm run fetch:bios` after adding NOTABLE FIGURES, review
 * the results (wrong-subject matches happen), then commit the JSON.
 *
 * Overrides: `data/people/overrides.json` maps `<lang>: { <slug>: title }` for
 * figures whose Wikipedia article title differs from the display name. A `null`
 * title means "skip this person" (fictional/non-person entries).
 *
 * SR flow: tries sr.wikipedia.org first; on a miss, falls back to the paired EN
 * person's article on en.wikipedia.org (reverse personPairs lookup) and marks
 * `sourceLang: 'en'`.
 * Use --refresh-attribution to backfill existing files without changing prose.
 */

import { loadTimelines, buildPeopleIndex } from '../src/lib/loadTimelines';
import { personPairs } from '../src/lib/seo';
import { cyrillicToLatin, collapseRedundantParenthetical } from '../src/lib/serbianLatin';
import type { PersonBio } from '../src/lib/peopleBios';
import { BIO_LICENSE, BIO_LICENSE_URL, imageAttribution, portraitSource } from '../src/lib/wikimedia';
import type { ImageAttribution, WikiImageInfo } from '../src/lib/wikimedia';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA_DIR = join(ROOT, 'data', 'people');
const USER_AGENT =
  'alternate-history-wiki-bio-fetcher/1.0 (https://zlatanstajic.github.io/alternate-history-wiki/)';
const DELAY_MS = 250;

type Overrides = Partial<Record<'en' | 'sr', Record<string, string | null>>>;

const overridesPath = join(DATA_DIR, 'overrides.json');
const overrides: Overrides = existsSync(overridesPath)
  ? (JSON.parse(readFileSync(overridesPath, 'utf8')) as Overrides)
  : {};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const portraitCredits = new Map<string, ImageAttribution | null>();

/** Resolve file-specific terms, caching shared portraits across both locales. */
export async function fetchPortraitCredit(imageUrl: string | null): Promise<ImageAttribution | null> {
  if (!imageUrl) return null;
  const source = portraitSource(imageUrl);
  if (!source) return null;
  const key = `${source.api}:${source.title}`;
  if (portraitCredits.has(key)) return portraitCredits.get(key)!;
  const url = new URL(source.api);
  url.search = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo',
    iiprop: 'extmetadata|url', titles: source.title,
  }).toString();
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching portrait credit`);
  const body = await res.json() as {
    error?: { info?: string };
    query?: { pages?: Record<string, { imageinfo?: WikiImageInfo[] }> };
  };
  if (body.error || !body.query?.pages) throw new Error(body.error?.info ?? 'Malformed image metadata response');
  const page = Object.values(body.query.pages)[0];
  const credit = imageAttribution(page?.imageinfo?.[0]);
  portraitCredits.set(key, credit);
  await sleep(DELAY_MS);
  return credit;
}

async function refreshAttribution(): Promise<void> {
  let changed = 0;
  let withheld = 0;
  for (const lang of ['en', 'sr'] as const) {
    const dir = join(DATA_DIR, lang);
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.json')).sort()) {
      const path = join(dir, file);
      const current = readFileSync(path, 'utf8');
      const bio = JSON.parse(current) as PersonBio;
      bio.bioLicense = BIO_LICENSE;
      bio.bioLicenseUrl = BIO_LICENSE_URL;
      bio.bioModified = lang === 'sr';
      bio.imageAttribution = await fetchPortraitCredit(bio.imageUrl);
      if (bio.imageUrl && !bio.imageAttribution) {
        withheld++;
        console.log(`    ~ ${lang}/${file}: portrait withheld (reuse terms not established)`);
      }
      const next = JSON.stringify(bio, null, 2) + '\n';
      if (next !== current) {
        writeFileSync(path, next);
        changed++;
      }
    }
    console.log(`${lang.toUpperCase()}: attribution refreshed`);
  }
  console.log(`Attribution: ${changed} files updated; ${withheld} portraits withheld.`);
}

interface WikiSummary {
  type?: string;
  title?: string;
  extract?: string;
  thumbnail?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

/** GET the REST summary; null on 404/disambiguation/malformed. */
async function fetchSummary(wikiLang: 'en' | 'sr', title: string): Promise<WikiSummary | null> {
  const url = `https://${wikiLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    title.replace(/ /g, '_')
  )}`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const body = (await res.json()) as WikiSummary;
  if (body.type === 'disambiguation') {
    console.log(`    ~ disambiguation page for "${title}" (${wikiLang}) — skipped`);
    return null;
  }
  if (!body.extract || !body.content_urls?.desktop?.page) return null;
  return body;
}

// Reverse personPairs: SR slug -> EN slug (for the SR->EN fallback).
const srToEn = new Map(Object.entries(personPairs).map(([enSlug, srSlug]) => [srSlug, enSlug]));

async function main() {
  if (process.argv.includes('--refresh-attribution')) {
    await refreshAttribution();
    return;
  }
  let fetched = 0;
  let skippedExisting = 0;
  let skippedOverride = 0;
  const failed: string[] = [];

  // EN people index built up front — also feeds the SR->EN fallback names.
  const enPeople = buildPeopleIndex(loadTimelines(join(ROOT, 'data', 'timelines', 'en'), 'en').timelines);
  const enNameBySlug = new Map(enPeople.map((p) => [p.slug, p.name]));

  for (const lang of ['en', 'sr'] as const) {
    const people =
      lang === 'en'
        ? enPeople
        : buildPeopleIndex(loadTimelines(join(ROOT, 'data', 'timelines', 'sr'), 'sr').timelines);
    const outDir = join(DATA_DIR, lang);
    mkdirSync(outDir, { recursive: true });
    console.log(`\n${lang.toUpperCase()}: ${people.length} people`);

    for (const person of people) {
      const outFile = join(outDir, `${person.slug}.json`);
      if (existsSync(outFile)) {
        skippedExisting++;
        continue;
      }
      const override = overrides[lang]?.[person.slug];
      if (override === null) {
        console.log(`    - ${person.slug}: skipped by override`);
        skippedOverride++;
        continue;
      }
      const title = override ?? person.name;

      try {
        let sourceLang: 'en' | 'sr' = lang;
        let summary = await fetchSummary(lang, title);
        await sleep(DELAY_MS);

        // SR miss -> paired EN person's name on en.wikipedia (unless the EN
        // side is itself skipped by a null override).
        if (!summary && lang === 'sr') {
          const enSlug = srToEn.get(person.slug);
          const enOverride = overrides.en?.[enSlug ?? ''];
          const enTitle =
            enOverride === null ? undefined : enOverride ?? (enSlug ? enNameBySlug.get(enSlug) : undefined);
          if (enTitle) {
            summary = await fetchSummary('en', enTitle);
            sourceLang = 'en';
            await sleep(DELAY_MS);
          }
        }

        if (!summary) {
          console.log(`    x ${person.slug}: no article found`);
          failed.push(`${lang}/${person.slug}`);
          continue;
        }

        // The SR site chrome is sr-Latn, so SR-directory bios are stored in
        // Serbian Latin. sr.wikipedia serves Cyrillic; EN-fallback prose is
        // English but can carry Cyrillic parentheticals — transliterating is a
        // no-op on pure Latin/English text, so apply it to all SR output.
        // SR bios: transliterate to Latin, then collapse any parenthetical that
        // just repeats the preceding token (a native-script gloss that folded to
        // the same Latin word, e.g. "Lunjevica (Lunjevica)" → "Lunjevica").
        const toLatin =
          lang === 'sr'
            ? (s: string) => collapseRedundantParenthetical(cyrillicToLatin(s))
            : (s: string) => s;
        const imageAlt = summary.thumbnail ? summary.title ?? person.name : null;
        const bio: PersonBio = {
          slug: person.slug,
          name: person.name,
          bio: toLatin(summary.extract!),
          wikipediaUrl: summary.content_urls!.desktop!.page!,
          imageUrl: summary.thumbnail?.source ?? null,
          imageAlt: imageAlt ? toLatin(imageAlt) : null,
          sourceLang,
          fetchedAt: new Date().toISOString(),
          bioLicense: BIO_LICENSE,
          bioLicenseUrl: BIO_LICENSE_URL,
          bioModified: lang === 'sr',
          imageAttribution: await fetchPortraitCredit(summary.thumbnail?.source ?? null),
        };
        if (bio.imageUrl && !bio.imageAttribution) {
          console.log(`    ~ ${person.slug}: portrait withheld (reuse terms not established)`);
        }
        writeFileSync(outFile, JSON.stringify(bio, null, 2) + '\n');
        console.log(`    + ${person.slug} (${sourceLang}.wikipedia: ${summary.title})`);
        fetched++;
      } catch (e) {
        console.log(`    x ${person.slug}: ${(e as Error).message}`);
        failed.push(`${lang}/${person.slug}`);
      }
    }
  }

  console.log(
    `\nDone: ${fetched} fetched, ${skippedExisting} already present, ${skippedOverride} skipped by override, ${failed.length} failed.`
  );
  if (failed.length) console.log(`Failed: ${failed.join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
