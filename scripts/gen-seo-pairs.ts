/**
 * Generates the EN<->SR hreflang pair maps in src/lib/seo.ts from the manual
 * manifest data/timelines/pairs.json plus the timeline .txt files on disk.
 *
 * Run: npm run gen:seo            (rewrites the two blocks in seo.ts)
 *      npm run gen:seo -- --check (CI/drift guard: exits 1 if seo.ts is stale)
 *
 * - timelinePairs comes straight from data/timelines/pairs.json (the one piece of
 *   human knowledge: which SR translation corresponds to which EN original).
 * - personPairs is DERIVED: for each paired timeline the EN and SR NOTABLE
 *   FIGURES lists are positionally aligned, so we zip them and run personSlug
 *   on each name. A person appearing in several timelines is de-duplicated.
 *
 * Hard errors (throw): a manifest slug with no file, or an EN/SR NOTABLE
 * FIGURES count mismatch, or the same EN person slug resolving to two different
 * SR slugs. Soft warnings (stderr): EN files missing from the manifest, or SR
 * files no manifest pair references.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { parse } from '../src/lib/parse';
import { personSlug } from '../src/lib/personSlug';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const EN_DIR = join(ROOT, 'data', 'timelines', 'en');
const SR_DIR = join(ROOT, 'data', 'timelines', 'sr');
const MANIFEST = join(ROOT, 'data', 'timelines', 'pairs.json');
const SEO_FILE = join(ROOT, 'src', 'lib', 'seo.ts');

export interface BuiltPairs {
  timelinePairs: Record<string, string>;
  personPairs: Record<string, string>;
  warnings: string[];
}

const sortByKey = (obj: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)));

const slugsIn = (dir: string): string[] =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.txt'))
    .map((f) => f.replace(/\.txt$/, ''));

/** Build both pair maps from the manifest + files. Throws on structural errors. */
export function buildPairs(): BuiltPairs {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
    pairs: Record<string, string | null>;
  };
  const pairs = manifest.pairs ?? {};
  const warnings: string[] = [];
  const timelinePairs: Record<string, string> = {};
  const personPairs: Record<string, string> = {};
  const conflicts: string[] = [];

  const enSlugs = slugsIn(EN_DIR);
  const srSlugs = new Set(slugsIn(SR_DIR));
  const referencedSr = new Set<string>();

  for (const en of enSlugs) {
    if (!(en in pairs)) {
      warnings.push(`EN timeline missing from manifest: "${en}" — add it to data/timelines/pairs.json`);
    }
  }

  for (const [en, sr] of Object.entries(pairs)) {
    if (!existsSync(join(EN_DIR, `${en}.txt`))) {
      throw new Error(`manifest EN slug has no file: data/timelines/en/${en}.txt`);
    }
    if (sr == null) continue; // EN-only timeline: no hreflang alternate

    if (!srSlugs.has(sr)) {
      throw new Error(`manifest SR slug has no file: data/timelines/sr/${sr}.txt (paired with "${en}")`);
    }
    referencedSr.add(sr);
    timelinePairs[en] = sr;

    const enFigs = parse(`${en}.txt`, EN_DIR, 'en').figures ?? [];
    const srFigs = parse(`${sr}.txt`, SR_DIR, 'sr').figures ?? [];
    if (enFigs.length !== srFigs.length) {
      throw new Error(
        `NOTABLE FIGURES count mismatch: "${en}" has ${enFigs.length}, "${sr}" has ${srFigs.length} — ` +
          `the two lists must be positionally aligned (same order, same length)`
      );
    }
    for (let i = 0; i < enFigs.length; i++) {
      const k = personSlug(enFigs[i].name);
      const v = personSlug(srFigs[i].name);
      if (!k || !v) continue;
      if (k in personPairs && personPairs[k] !== v) {
        conflicts.push(
          `"${k}": already '${personPairs[k]}', now '${v}' (from ${en} / ${sr}, figure "${enFigs[i].name}")`
        );
        continue;
      }
      personPairs[k] = v;
    }
  }

  for (const sr of srSlugs) {
    if (!referencedSr.has(sr)) {
      warnings.push(`SR timeline referenced by no manifest pair: "${sr}"`);
    }
  }

  if (conflicts.length) {
    throw new Error(
      `person slug conflicts (one EN slug -> multiple SR slugs); reconcile the NOTABLE FIGURES ordering:\n  ` +
        conflicts.join('\n  ')
    );
  }

  return { timelinePairs: sortByKey(timelinePairs), personPairs: sortByKey(personPairs), warnings };
}

/** Render one `export const NAME: Record<string, string> = { ... };` block. */
function renderBlock(name: string, obj: Record<string, string>): string {
  const body = Object.entries(obj)
    .map(([k, v]) => `  '${k}': '${v}',`)
    .join('\n');
  return `export const ${name}: Record<string, string> = {\n${body}\n};`;
}

/** Replace an existing const block in seo.ts source, preserving its doc comment. */
function replaceBlock(src: string, name: string, obj: Record<string, string>): string {
  // Values/keys are [a-z0-9-] only (no braces), so the first `\n};` terminates.
  const re = new RegExp(`export const ${name}: Record<string, string> = \\{[\\s\\S]*?\\n\\};`);
  if (!re.test(src)) throw new Error(`could not locate "${name}" block in ${SEO_FILE}`);
  return src.replace(re, renderBlock(name, obj));
}

/** Apply both generated blocks to the given seo.ts source text. */
export function applyToSource(src: string, built: BuiltPairs): string {
  let out = replaceBlock(src, 'timelinePairs', built.timelinePairs);
  out = replaceBlock(out, 'personPairs', built.personPairs);
  return out;
}

function main(): void {
  const check = process.argv.includes('--check');
  const built = buildPairs();
  for (const w of built.warnings) console.warn(`⚠ ${w}`);

  const current = readFileSync(SEO_FILE, 'utf8');
  const next = applyToSource(current, built);
  const tl = Object.keys(built.timelinePairs).length;
  const pp = Object.keys(built.personPairs).length;

  if (check) {
    if (next !== current) {
      console.error('✗ src/lib/seo.ts pair maps are stale. Run: npm run gen:seo');
      process.exit(1);
    }
    console.log(`✓ seo.ts pair maps in sync (${tl} timelines, ${pp} people)`);
    return;
  }

  if (next !== current) {
    writeFileSync(SEO_FILE, next);
    console.log(`✓ wrote src/lib/seo.ts (${tl} timelines, ${pp} people)`);
  } else {
    console.log(`✓ src/lib/seo.ts already up to date (${tl} timelines, ${pp} people)`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
