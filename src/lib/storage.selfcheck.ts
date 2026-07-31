/**
 * Storage-module self-check (assert-based, no framework).
 * Run: `npx tsx src/lib/storage.selfcheck.ts` — exits non-zero on failure.
 * Guards the blob shape contract and round-trip correctness.
 */
import assert from 'node:assert/strict';

// Minimal in-memory localStorage shim (getItem/setItem/removeItem/key/length).
class MockStorage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number): string | null {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string): string | null {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  keys(): string[] {
    return [...this.m.keys()];
  }
}

(globalThis as { localStorage?: unknown }).localStorage = new MockStorage();

async function main() {
  const store = globalThis.localStorage as unknown as MockStorage;
  const { load, isRead, setRead, setList, getList, setLang, getLang } = await import('./storage.js').catch(() => import('./storage.ts' as string));

  // Fresh store → defaults returned.
  const d = load();
  assert.equal(d.v, 1, 'default version');
  assert.equal(d.lang, 'en', 'default lang');
  assert.deepEqual(d.read, { en: [], sr: [] }, 'default read empty');
  assert.deepEqual(d.list, { q: '', read: 'all', date: 'all' }, 'default list');

  // setRead / isRead round-trip.
  setRead('alpha', 'en', true);
  setRead('beta', 'en', true);
  assert.ok(isRead('alpha', 'en'), 'isRead alpha en');
  assert.ok(isRead('beta', 'en'), 'isRead beta en');
  assert.ok(!isRead('alpha', 'sr'), 'alpha not read under sr');

  // setRead false removes.
  setRead('alpha', 'en', false);
  assert.ok(!isRead('alpha', 'en'), 'alpha unread after setRead false');

  // setList / getList round-trip.
  setList({ q: 'mars', read: 'read' });
  const list = getList();
  assert.equal(list.q, 'mars', 'list q');
  assert.equal(list.read, 'read', 'list read');

  // setLang / getLang round-trip.
  setLang('sr');
  assert.equal(getLang(), 'sr', 'lang sr');

  // Blob is stored under ahw:data.
  assert.ok(store.getItem('ahw:data') !== null, 'blob key is ahw:data');

  console.log('storage self-check OK');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
