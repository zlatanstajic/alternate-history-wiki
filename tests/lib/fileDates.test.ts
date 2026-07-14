// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const statSync = vi.fn();
vi.mock('node:fs', () => ({ statSync: (...a: unknown[]) => statSync(...a) }));

import { getFileDates } from '../../src/lib/fileDates';

beforeEach(() => {
  statSync.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe('getFileDates', () => {
  it('created = birthtime, modified = mtime from the filesystem', () => {
    statSync.mockReturnValue({
      birthtime: new Date('2020-01-01T00:00:00Z'),
      mtime: new Date('2025-03-01T00:00:00Z'),
    });
    const { created, modified } = getFileDates('a.txt', '/src');
    expect(created.toISOString()).toBe('2020-01-01T00:00:00.000Z');
    expect(modified.toISOString()).toBe('2025-03-01T00:00:00.000Z');
  });

  it('joins srcDir and file to stat the right path', () => {
    statSync.mockReturnValue({
      birthtime: new Date('2018-01-01T00:00:00Z'),
      mtime: new Date('2018-02-01T00:00:00Z'),
    });
    getFileDates('a.txt', '/src');
    expect(statSync).toHaveBeenCalledWith('/src/a.txt');
  });
});
