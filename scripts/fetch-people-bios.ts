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
 */

import { loadTimelines, buildPeopleIndex } from '../src/lib/loadTimelines';
import { personPairs } from '../src/lib/seo';
import { cyrillicToLatin, collapseRedundantParenthetical } from '../src/lib/serbianLatin';
import type { PersonBio } from '../src/lib/peopleBios';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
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
        };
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

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
