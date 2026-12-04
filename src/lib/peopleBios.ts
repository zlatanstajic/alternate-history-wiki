import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PersonIndexEntry } from './loadTimelines';
import { BIO_LICENSE, BIO_LICENSE_URL, validImageAttribution } from './wikimedia';
import type { ImageAttribution } from './wikimedia';

/** Wikipedia-sourced bio for one person, persisted as committed JSON. */
export interface PersonBio {
  slug: string;
  name: string;
  bio: string;
  wikipediaUrl: string;
  imageUrl: string | null;
  imageAlt: string | null;
  sourceLang: 'en' | 'sr';
  fetchedAt: string;
  bioLicense: string;
  bioLicenseUrl: string;
  bioModified: boolean;
  imageAttribution: ImageAttribution | null;
}

/**
 * Load all committed bio JSON files from a `data/people/<lang>` directory.
 * Missing dir → empty map. Malformed files are skipped with a warning —
 * never throws (graceful degrade keeps the build offline-safe).
 */
export function loadPeopleBios(dir: string): Map<string, PersonBio> {
  const bios = new Map<string, PersonBio>();
  if (!existsSync(dir)) return bios;
  const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  for (const file of files) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, file), 'utf8')) as PersonBio;
      if (!raw || typeof raw.slug !== 'string' || typeof raw.bio !== 'string') {
        console.warn(`  ! Skipping invalid bio file ${file}`);
        continue;
      }
      // Guard against a drifted file whose slug no longer matches its name — it
      // would silently mis-attach to the wrong person.
      const stem = file.replace(/\.json$/, '');
      if (raw.slug !== stem) {
        console.warn(`  ! Skipping bio file ${file}: slug "${raw.slug}" != filename stem "${stem}"`);
        continue;
      }
      // Only trust https URLs (the JSON is committed, but validate defensively).
      if (typeof raw.wikipediaUrl !== 'string' || !raw.wikipediaUrl.startsWith('https://')) {
        console.warn(`  ! Skipping bio file ${file}: wikipediaUrl is not an https URL`);
        continue;
      }
      if (raw.imageUrl != null && (typeof raw.imageUrl !== 'string' || !raw.imageUrl.startsWith('https://'))) {
        console.warn(`  ! Skipping bio file ${file}: imageUrl is not null or an https URL`);
        continue;
      }
      // Legacy files keep their text; uncredited images must not reach either
      // the page or JSON-LD. Refresh credits with fetch:bios -- --refresh-attribution.
      const imageAttribution = validImageAttribution(raw.imageAttribution) ? raw.imageAttribution : null;
      bios.set(raw.slug, {
        ...raw,
        bioLicense: BIO_LICENSE,
        bioLicenseUrl: BIO_LICENSE_URL,
        bioModified: raw.bioModified === true,
        imageAttribution,
        imageUrl: imageAttribution ? raw.imageUrl : null,
      });
    } catch (e) {
      console.warn(`  ! Skipping malformed bio file ${file}: ${(e as Error).message}`);
    }
  }
  return bios;
}

/** Pure: attach bios to people-index entries by slug; entries without a bio pass through untouched. */
export function attachBios(
  people: PersonIndexEntry[],
  bios: Map<string, PersonBio>,
): PersonIndexEntry[] {
  return people.map((p) => {
    const bio = bios.get(p.slug);
    return bio ? { ...p, bio } : p;
  });
}
