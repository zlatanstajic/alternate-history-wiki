// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { parseDate } from '../../src/lib/parseDate';

describe('parseDate', () => {
  it('parses a valid YYYY-MM-DD as a UTC-midnight Date', () => {
    const d = parseDate('2026-07-14', 'a.txt', 'Created');
    expect(d.toISOString()).toBe('2026-07-14T00:00:00.000Z');
  });

  it('throws on a regex miss (wrong shape)', () => {
    expect(() => parseDate('14-07-2026', 'a.txt', 'Created')).toThrow(
      /a\.txt: invalid Created date "14-07-2026"/
    );
  });

  it('throws on an impossible date that fails the round-trip', () => {
    expect(() => parseDate('2026-13-40', 'a.txt', 'Updated')).toThrow(
      /a\.txt: invalid Updated date "2026-13-40"/
    );
  });
});
