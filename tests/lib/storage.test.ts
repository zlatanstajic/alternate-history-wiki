import { describe, it, expect, beforeEach } from 'vitest';
import {
  load,
  save,
  setRead,
  setList,
  getList,
  getTheme,
  setTheme,
  importFromFile,
} from '../../src/lib/storage';

const fileFrom = (obj: unknown) =>
  new File([typeof obj === 'string' ? obj : JSON.stringify(obj)], 'd.json', {
    type: 'application/json',
  });

const valid = { v: 1, lang: 'sr', read: { en: ['a'], sr: ['b'] }, list: { q: 'hi' } };

beforeEach(() => localStorage.clear());

describe('storage blob', () => {
  it('returns default on missing/invalid blob', () => {
    expect(load().v).toBe(1);
    localStorage.setItem('ahw:data', '{ not json');
    expect(load().read.en).toEqual([]);
  });

  it('merges partial stored blob', () => {
    localStorage.setItem('ahw:data', JSON.stringify({ lang: 'sr', read: { en: ['x'] } }));
    const d = load();
    expect(d.lang).toBe('sr');
    expect(d.read.en).toEqual(['x']);
  });

  it('setRead is a no-op when already in desired state', () => {
    setRead('a', 'en', false); // not present, turn off => no-op
    expect(load().read.en).toEqual([]);
    setRead('a', 'en', true);
    setRead('a', 'en', true); // already on => no-op
    expect(load().read.en).toEqual(['a']);
  });

  it('setList/getList round-trips', () => {
    setList({ q: 'query', read: 'unread' });
    expect(getList().q).toBe('query');
    expect(getList().read).toBe('unread');
  });

  it('save is a no-op safety valve', () => {
    save(load());
    expect(load().v).toBe(1);
  });

  it('theme defaults to auto when blob lacks it', () => {
    localStorage.setItem('ahw:data', JSON.stringify({ lang: 'en' }));
    expect(load().theme).toBe('auto');
  });

  it('setTheme/getTheme round-trips', () => {
    setTheme('dark');
    expect(getTheme()).toBe('dark');
    setTheme('light');
    expect(getTheme()).toBe('light');
  });
});

describe('importFromFile', () => {
  it('imports a valid blob', async () => {
    const res = await importFromFile(fileFrom(valid));
    expect(res).toEqual({ ok: true });
    expect(load().lang).toBe('sr');
    expect(load().read.sr).toEqual(['b']);
    expect(load().list.q).toBe('hi');
  });

  it('rejects non-JSON', async () => {
    expect(await importFromFile(fileFrom('{bad'))).toEqual({ ok: false, error: 'parse' });
  });

  it('rejects wrong version', async () => {
    expect(await importFromFile(fileFrom({ ...valid, v: 2 }))).toEqual({
      ok: false,
      error: 'version',
    });
  });

  it('rejects bad shape', async () => {
    expect(await importFromFile(fileFrom({ v: 1, lang: 'xx', read: {} }))).toEqual({
      ok: false,
      error: 'shape',
    });
  });

  it('imports a blob WITH theme (restored)', async () => {
    const res = await importFromFile(fileFrom({ ...valid, theme: 'dark' }));
    expect(res).toEqual({ ok: true });
    expect(load().theme).toBe('dark');
  });

  it('imports a blob WITHOUT theme (stays auto)', async () => {
    const res = await importFromFile(fileFrom(valid));
    expect(res).toEqual({ ok: true });
    expect(load().theme).toBe('auto');
  });

  it('rejects a present-but-invalid theme value', async () => {
    expect(await importFromFile(fileFrom({ ...valid, theme: 'neon' }))).toEqual({
      ok: false,
      error: 'shape',
    });
  });
});
