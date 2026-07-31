// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildPairs } from '../../scripts/gen-seo-pairs';
import { timelinePairs, personPairs } from '../../src/lib/seo';

/**
 * Drift guard: the pair maps in src/lib/seo.ts must equal what the generator
 * derives from data/timelines/pairs.json + the timeline .txt files. If either of
 * these fails, the maps are stale — run `npm run gen:seo` to regenerate.
 */
describe('seo pair maps are in sync with data/timelines/pairs.json', () => {
  const built = buildPairs();

  it('the manifest + files produce no structural warnings', () => {
    // Missing pairing or an orphaned SR file is a content bug worth surfacing.
    expect(built.warnings).toEqual([]);
  });

  it('timelinePairs matches the generator (run `npm run gen:seo` if this fails)', () => {
    expect(timelinePairs).toEqual(built.timelinePairs);
  });

  it('personPairs matches the generator (run `npm run gen:seo` if this fails)', () => {
    expect(personPairs).toEqual(built.personPairs);
  });
});
