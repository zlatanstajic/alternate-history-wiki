import type { Lang } from '../i18n/strings';

/**
 * Single versioned localStorage blob for all persisted client state.
 *
 * SSR/hydration parity: the blob is read only on mount / in effects, never
 * during render or in prerender.ts. `lang` is write-through only — it is stored
 * for export/inspection but never read back at render time (language stays
 * path-derived in LangContext), preserving byte-identical first paint.
 */

const KEY = 'ahw:data';
const VERSION = 1;

export type Theme = 'light' | 'dark' | 'auto';

export interface ListState {
  q: string;
  read: 'all' | 'read' | 'unread';
  date: 'all' | 'week' | 'month' | 'older';
  page: number;
}

export interface Data {
  v: number;
  lang: Lang;
  theme: Theme;
  read: Record<Lang, string[]>;
  list: ListState;
}

function defaultData(): Data {
  return {
    v: VERSION,
    lang: 'en',
    theme: 'auto',
    read: { en: [], sr: [] },
    list: { q: '', read: 'all', date: 'all', page: 1 },
  };
}

/** Read `ahw:data`; never throws. Returns fresh default on missing/invalid/SSR. */
export function load(): Data {
  if (typeof localStorage === 'undefined') return defaultData();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultData();
    const parsed = JSON.parse(raw);
    // Shallow-merge over default so partial/older blobs stay usable.
    const d = defaultData();
    if (parsed && typeof parsed === 'object') {
      if (parsed.lang === 'en' || parsed.lang === 'sr') d.lang = parsed.lang;
      if (parsed.theme === 'light' || parsed.theme === 'dark' || parsed.theme === 'auto')
        d.theme = parsed.theme;
      if (parsed.read && typeof parsed.read === 'object') {
        if (Array.isArray(parsed.read.en)) d.read.en = parsed.read.en;
        if (Array.isArray(parsed.read.sr)) d.read.sr = parsed.read.sr;
      }
      if (parsed.list && typeof parsed.list === 'object') d.list = { ...d.list, ...parsed.list };
    }
    return d;
  } catch {
    return defaultData();
  }
}

export function save(data: Data): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(KEY, JSON.stringify(data));
}

export function isRead(slug: string, lang: Lang): boolean {
  return load().read[lang].includes(slug);
}

export function setRead(slug: string, lang: Lang, on: boolean): void {
  const d = load();
  const list = d.read[lang];
  const has = list.includes(slug);
  if (on && !has) d.read[lang] = [...list, slug];
  else if (!on && has) d.read[lang] = list.filter((s) => s !== slug);
  else return;
  save(d);
}

export function getList(): ListState {
  return load().list;
}

export function setList(partial: Partial<ListState>): void {
  const d = load();
  d.list = { ...d.list, ...partial };
  save(d);
}

export function getLang(): Lang {
  return load().lang;
}

export function setLang(lang: Lang): void {
  const d = load();
  d.lang = lang;
  save(d);
}

export function getTheme(): Theme {
  return load().theme;
}

export function setTheme(theme: Theme): void {
  const d = load();
  d.theme = theme;
  save(d);
}


/** Serialize current blob and trigger a `.json` download. */
export function exportToFile(): void {
  const blob = new Blob([JSON.stringify(load(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'ahw-data.json';
  a.click();
  URL.revokeObjectURL(url);
}

function isValid(x: unknown): x is Data {
  if (!x || typeof x !== 'object') return false;
  const d = x as Record<string, unknown>;
  if (d.v !== VERSION) return false;
  if (d.lang !== 'en' && d.lang !== 'sr') return false;
  // theme is optional: reject only a present-but-invalid value (old exports lack it).
  if (d.theme !== undefined && d.theme !== 'light' && d.theme !== 'dark' && d.theme !== 'auto')
    return false;
  const read = d.read;
  if (!read || typeof read !== 'object') return false;
  for (const lang of ['en', 'sr'] as const) {
    const arr = (read as Record<string, unknown>)[lang];
    if (!Array.isArray(arr) || !arr.every((s) => typeof s === 'string')) return false;
  }
  return true;
}

/** Parse + validate a `.json` file; REPLACE `ahw:data` on success. Never corrupts on failure. */
export async function importFromFile(file: File): Promise<{ ok: true } | { ok: false; error: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return { ok: false, error: 'parse' };
  }
  if (!parsed || typeof parsed !== 'object' || (parsed as Record<string, unknown>).v !== VERSION) {
    return { ok: false, error: 'version' };
  }
  if (!isValid(parsed)) return { ok: false, error: 'shape' };

  // Normalize through load()'s merge so list defaults fill in if absent/bad.
  const d = defaultData();
  const p = parsed as Data;
  d.lang = p.lang;
  if (p.theme) d.theme = p.theme;
  d.read = { en: p.read.en, sr: p.read.sr };
  if (p.list && typeof p.list === 'object') d.list = { ...d.list, ...p.list };
  save(d);
  return { ok: true };
}
