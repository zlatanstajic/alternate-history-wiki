/**
 * Parser self-check. Run: npx tsx scripts/parse.check.ts
 * Asserts marker parsing, TL;DR/figures extraction, sentence-block grouping,
 * dash handling, and malformed-input throw. No test framework.
 */
import { parse } from '../src/lib/parse';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC_DIR = join(ROOT, 'data', 'timelines', 'en');

// 1. Representative real file parses with all expected fields.
const rep = 'ivan-stambolic-was-never-murdered.txt';
const t = parse(rep, SRC_DIR);
assert.equal(t.slug, 'ivan-stambolic-was-never-murdered', 'slug from filename');
assert.ok(t.title.length > 0, 'title extracted');
assert.ok(t.tags.length >= 2 && t.tags.length <= 4, '2–4 tags extracted');
assert.ok(t.partOne.blocks.length > 0, 'partOne blocks');
assert.ok(t.partTwo.blocks.length > 0, 'partTwo blocks');
assert.ok(t.partOne.text.includes(t.partOne.blocks[0].split(' ')[0]), 'raw text preserved for search');
assert.ok(t.tldr && t.tldr.length > 0, 'TL;DR extracted');
assert.ok(t.figures && t.figures.length > 0, 'figures extracted');
// Figure dash split: name and desc separated on space-dash-space.
const fig = t.figures![0];
assert.ok(fig.name.length > 0, 'figure name');

// 2. 3-sentence block grouping.
const first = t.partOne.blocks[0];
const sentenceCount = (first.match(/[.!?](\s|$)/g) || []).length;
assert.ok(sentenceCount <= 3, `first block has <=3 sentences, got ${sentenceCount}`);

// 3. All real files parse without throwing.
const files = readdirSync(SRC_DIR).filter((f) => f.endsWith('.txt'));
for (const f of files) parse(f, SRC_DIR);
assert.ok(files.length > 0, 'at least one timeline present');

// 3b. Serbian locale parses with Serbian markers.
const SR_DIR = join(ROOT, 'data', 'timelines', 'sr');
const srFiles = readdirSync(SR_DIR).filter((f) => f.endsWith('.txt'));
for (const f of srFiles) {
  const st = parse(f, SR_DIR, 'sr');
  assert.ok(st.partOne.blocks.length > 0, `sr ${f}: partOne blocks`);
  assert.ok(st.partTwo.blocks.length > 0, `sr ${f}: partTwo blocks`);
}
assert.ok(srFiles.length > 0, 'at least one Serbian timeline present');

// 4. Malformed input throws (missing PART TWO marker).
const dir = mkdtempSync(join(tmpdir(), 'ah-parse-check-'));
try {
  writeFileSync(
    join(dir, 'bad.txt'),
    'Title\n\nCreated: 2026-07-14\nUpdated: 2026-07-14\nTags: politics, technology\n\nPART ONE: RECORDED HISTORY\nSome text.\n'
  );
  assert.throws(() => parse('bad.txt', dir), /missing marker "PART TWO/, 'missing PART TWO throws');
  writeFileSync(join(dir, 'empty.txt'), '   \n\n');
  assert.throws(() => parse('empty.txt', dir), /empty file/, 'empty file throws');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`✓ parser self-check passed (${files.length} files, malformed inputs throw)`);
