/**
 * One-off, MANUAL content migration. Run: npm run seed:dates
 *
 * Backfills `Created:`/`Updated:` header lines into every
 * data/timelines/{en,sr}/*.txt from git history, so the parser can read
 * author-declared dates instead of filesystem stats. NOT part of build/CI
 * (like fetch:bios / gen-og-image). Idempotent: files already carrying both
 * fields are skipped.
 *
 * Created = first-add commit date (git log --diff-filter=A --format=%aI).
 * Updated = last-commit date (git log -1 --format=%aI).
 * Uncommitted files fall back to today's date for both (warns).
 */
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const today = new Date().toISOString().slice(0, 10);

/** Returns the ISO date-only (YYYY-MM-DD) from a git log format, or null. */
function gitDate(args: string): string | null {
  try {
    const out = execSync(`git log ${args}`, {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    if (!out) return null;
    // For --diff-filter=A the earliest add is the last line (git lists newest first).
    const lines = out.split(/\r?\n/).filter(Boolean);
    const line = lines[lines.length - 1];
    return line.slice(0, 10);
  } catch {
    return null;
  }
}

const fellBack: string[] = [];

for (const locale of ['en', 'sr'] as const) {
  const dir = join(ROOT, 'data', 'timelines', locale);
  const files = readdirSync(dir).filter((f) => f.endsWith('.txt')).sort();

  for (const file of files) {
    const rel = `data/timelines/${locale}/${file}`;
    const path = join(dir, file);
    const raw = readFileSync(path, 'utf8');
    const lines = raw.split(/\r?\n/);

    const hasCreated = lines.some((l) => /^Created:/.test(l.trim()));
    const hasUpdated = lines.some((l) => /^Updated:/.test(l.trim()));
    if (hasCreated && hasUpdated) {
      continue; // idempotent skip
    }

    const created = gitDate(`--diff-filter=A --format=%aI -- "${rel}"`);
    const updated = gitDate(`-1 --format=%aI -- "${rel}"`);
    if (!created || !updated) {
      fellBack.push(rel);
    }

    const titleIdx = lines.findIndex((l) => l.trim() !== '');
    if (titleIdx === -1) {
      console.warn(`  ! ${rel}: empty file, skipped`);
      continue;
    }

    // Insert after the blank line following the title:
    //   title / blank / Created / Updated / blank / rest
    const hasBlankAfterTitle = (lines[titleIdx + 1] ?? '').trim() === '';
    const insertAt = hasBlankAfterTitle ? titleIdx + 2 : titleIdx + 1;
    const block = [
      `Created: ${created ?? today}`,
      `Updated: ${updated ?? today}`,
    ];
    if (!hasBlankAfterTitle) block.unshift('');
    block.push('');
    lines.splice(insertAt, 0, ...block);

    writeFileSync(path, lines.join('\n'), 'utf8');
    console.log(`  ✓ ${rel}: Created ${created ?? today}, Updated ${updated ?? today}`);
  }
}

if (fellBack.length) {
  console.warn(
    `\n! ${fellBack.length} file(s) had no git history; seeded with today (${today}). Hand-correct:\n` +
      fellBack.map((f) => `    ${f}`).join('\n')
  );
}
