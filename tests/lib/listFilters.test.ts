// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { dateBucket, dateFilterOf, readFilterOf } from '../../src/lib/listFilters';

describe('readFilterOf / dateFilterOf', () => {
  it('keeps every member of the vocabulary', () => {
    for (const v of ['all', 'read', 'unread']) expect(readFilterOf(v)).toBe(v);
    for (const v of ['all', 'week', 'month', 'older']) expect(dateFilterOf(v)).toBe(v);
  });

  it('falls back to all for unknown, empty, null and undefined values', () => {
    for (const v of ['bogus', 'READ', 'week', '', null, undefined]) {
      expect(readFilterOf(v)).toBe('all');
    }
    for (const v of ['bogus', 'Week', 'read', '', null, undefined]) {
      expect(dateFilterOf(v)).toBe('all');
    }
  });
});

describe('dateBucket', () => {
  const DAY = 24 * 60 * 60 * 1000;
  it('buckets by age', () => {
    expect(dateBucket(Date.now())).toBe('week');
    expect(dateBucket(Date.now() - 10 * DAY)).toBe('month');
    expect(dateBucket(Date.now() - 100 * DAY)).toBe('older');
  });
});
