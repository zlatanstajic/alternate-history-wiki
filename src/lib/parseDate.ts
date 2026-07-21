/**
 * Validates an author-declared date field value from a timeline .txt file.
 * Accepts strict `YYYY-MM-DD` only and requires a real UTC round-trip so
 * impossible dates (e.g. 2026-13-40) are rejected. Returns a UTC-midnight Date
 * so JSON-LD, sitemap lastmod, and Intl formatting stay timezone-stable.
 * Throws with a marker-style message on failure. No filesystem access.
 */
export function parseDate(value: string, file: string, field: string): Date {
  const fail = () => new Error(`${file}: invalid ${field} date "${value}"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw fail();
  const date = new Date(`${value}T00:00:00Z`);
  if (isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw fail();
  }
  return date;
}
