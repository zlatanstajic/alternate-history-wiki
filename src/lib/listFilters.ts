// Shared read/date filter vocabulary for the timeline listings (Timelines and
// each tag detail page), so both views bucket dates identically.

export type ReadFilter = 'all' | 'read' | 'unread';
export type DateFilter = 'all' | 'week' | 'month' | 'older';

export const READ_FILTERS = ['all', 'unread', 'read'] as const;
export const DATE_FILTERS = ['all', 'week', 'month', 'older'] as const;

/**
 * Coerce an untrusted read/date filter value (URL query param or the loosely
 * typed localStorage blob) to a member of its vocabulary, falling back to 'all'.
 */
export function readFilterOf(value: string | null | undefined): ReadFilter {
  return READ_FILTERS.includes(value as ReadFilter) ? (value as ReadFilter) : 'all';
}

export function dateFilterOf(value: string | null | undefined): DateFilter {
  return DATE_FILTERS.includes(value as DateFilter) ? (value as DateFilter) : 'all';
}

const DAY = 24 * 60 * 60 * 1000;

/** Bucket a timestamp into the date filter it belongs to (never returns 'all'). */
export function dateBucket(ts: number): DateFilter {
  const age = Date.now() - ts;
  if (age < 7 * DAY) return 'week';
  if (age < 30 * DAY) return 'month';
  return 'older';
}
