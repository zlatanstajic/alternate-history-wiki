import { describe, it, expect, beforeEach } from 'vitest';
import {
  load,
  save,
  setRead,
  setList,
  getList,
  clearList,
  defaultListState,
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
    setList('timelines', { q: 'query', read: 'unread' });
    expect(getList('timelines').q).toBe('query');
    expect(getList('timelines').read).toBe('unread');
  });

  it('keeps each view\'s filters in its own slot', () => {
    setList('timelines', { q: 'listing', tag: 'sports' });
    setList('people', { q: 'tesla' });
    setList('tag:politics', { read: 'read' });
    setList('tag:sports', { date: 'week' });

    expect(getList('timelines')).toMatchObject({ q: 'listing', tag: 'sports' });
    expect(getList('people').q).toBe('tesla');
    expect(getList('tag:politics')).toMatchObject({ read: 'read', date: 'all' });
    expect(getList('tag:sports')).toMatchObject({ date: 'week', read: 'all' });
    // A view that was never filtered reads as defaults, not as another's state.
    expect(getList('tag:war')).toEqual(defaultListState());
  });

  it('defaults every field of an unsaved view', () => {
    expect(getList('timelines')).toEqual({
      q: '',
      read: 'all',
      date: 'all',
      tag: 'all',
      sub: 'all',
    });
    // A stored slot missing fields still merges over the defaults.
    localStorage.setItem('ahw:data', JSON.stringify({ lists: { people: { q: 'x' } } }));
    expect(getList('people')).toEqual({ q: 'x', read: 'all', date: 'all', tag: 'all', sub: 'all' });
  });

  it('adopts a legacy single list blob as the timeline listing state', () => {
    localStorage.setItem('ahw:data', JSON.stringify({ list: { q: 'old', tag: 'politics' } }));
    expect(getList('timelines')).toMatchObject({ q: 'old', tag: 'politics' });
    expect(getList('people')).toEqual(defaultListState());
  });

  it('rejects list keys that are not a valid ListKey shape', () => {
    // Written as raw JSON: an object literal would set the prototype rather
    // than an own "__proto__" key, and JSON.stringify would then drop it.
    localStorage.setItem(
      'ahw:data',
      '{"lists":{"__proto__":{"q":"polluted"},"constructor":{"q":"nope"},' +
        '"tag:":{"q":"nope"},"tag:Bad Id":{"q":"nope"},"bogus":{"q":"nope"},' +
        '"people":{"q":"kept"}}}'
    );
    const d = load();
    expect(Object.keys(d.lists)).toEqual(['people']);
    expect(getList('people').q).toBe('kept');
    expect(({} as Record<string, unknown>).q).toBeUndefined();
  });

  it('setList merges, so a partial write keeps the other filters', () => {
    setList('timelines', { tag: 'sports', sub: 'formula-1' });
    setList('timelines', { q: 'massa', read: 'read', date: 'week' });
    expect(getList('timelines')).toEqual({
      q: 'massa',
      read: 'read',
      date: 'week',
      tag: 'sports',
      sub: 'formula-1',
    });
  });

  it('clearList drops one view and leaves the rest', () => {
    setList('timelines', { q: 'listing' });
    setList('people', { q: 'tesla' });
    clearList('timelines');
    expect(getList('timelines')).toEqual(defaultListState());
    expect(getList('people').q).toBe('tesla');
    // Clearing an absent slot is a no-op.
    clearList('tag:war');
    expect(getList('people').q).toBe('tesla');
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
    // The fixture carries a legacy single `list`, adopted as the listing's slot.
    expect(getList('timelines').q).toBe('hi');
  });

  it('imports per-view filter slots', async () => {
    const r = await importFromFile(
      fileFrom({
        v: 1,
        lang: 'en',
        read: { en: [], sr: [] },
        lists: { people: { q: 'tesla' }, 'tag:sports': { date: 'week' } },
      })
    );
    expect(r).toEqual({ ok: true });
    expect(getList('people').q).toBe('tesla');
    expect(getList('tag:sports')).toMatchObject({ date: 'week', read: 'all' });
    expect(getList('timelines')).toEqual(defaultListState());
  });

  it('skips invalid list keys on import', async () => {
    const r = await importFromFile(
      fileFrom(
        '{"v":1,"lang":"en","read":{"en":[],"sr":[]},"lists":' +
          '{"__proto__":{"q":"polluted"},"nope":{"q":"x"},"tag:sports":{"date":"week"}}}'
      )
    );
    expect(r).toEqual({ ok: true });
    expect(Object.keys(load().lists)).toEqual(['tag:sports']);
    expect(({} as Record<string, unknown>).q).toBeUndefined();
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
