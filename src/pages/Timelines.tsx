import React, { useEffect, useRef, useState } from 'react';
import { Header, Footer, ListFilters, ToTopFab, ListItemWithRead } from '../components/Shell';
import { getReadStateSync } from '../hooks/useRead';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLang } from '../i18n/LangContext';
import { dateBucket, dateFilterOf, readFilterOf } from '../lib/listFilters';
import type { DateFilter, ReadFilter } from '../lib/listFilters';
import * as storage from '../lib/storage';
import {
  isSubTagId,
  isTagId,
  subTagIdsByName,
  tagLabel,
  tagParent,
  topLevelTagIdsByName,
} from '../lib/tags';
import type { TagId } from '../lib/tags';

interface SearchEntry {
  slug: string;
  title: string;
  text: string;
  modified: number;
  tags?: readonly TagId[];
}

declare global {
  interface Window {
    __INDEX__?: SearchEntry[];
  }
}

type TagFilter = 'all' | TagId;
type SubFilter = 'all' | TagId;

/** Read a tag ID query param, keeping only IDs of the requested level. */
function tagParam(value: string | null, sub: boolean): TagId | null {
  if (!value || !isTagId(value)) return null;
  return isSubTagId(value) === sub ? value : null;
}

// Full listing filter state — every member is mirrored to the URL and persisted
// to this view's own slot in `ahw:data` (see storage.ListState / ListKey).
interface FilterState {
  q: string;
  read: ReadFilter;
  date: DateFilter;
  tag: TagFilter;
  sub: SubFilter;
}

/** This view's slot in the per-view filter store. */
const LIST_KEY: storage.ListKey = 'timelines';

function loadStored(): Partial<storage.ListState> {
  return storage.getList(LIST_KEY);
}

/**
 * A sub-category implies its parent, so a restored state that names a
 * sub-category but no tag gets the parent filled in. An explicit (and
 * contradictory) tag choice is left alone — the zero-result combination stays
 * reachable rather than being silently rewritten.
 */
function withParentTag(s: FilterState): FilterState {
  if (s.sub === 'all' || s.tag !== 'all') return s;
  const parent = tagParent(s.sub);
  return parent ? { ...s, tag: parent } : s;
}

// URL query params win over localStorage, else defaults.
function loadState(): FilterState {
  const params = new URLSearchParams(location.search);
  const stored = loadStored();
  const hasParams = [...params.keys()].length > 0;
  if (hasParams) {
    // A sub-category ID in ?tag= (an older nested-tag link) lands in the
    // sub-category filter, which is the control that now owns that level.
    const tagValue = params.get('tag');
    return withParentTag({
      q: params.get('q') || '',
      read: readFilterOf(params.get('read')),
      date: dateFilterOf(params.get('date')),
      tag: tagParam(tagValue, false) ?? 'all',
      sub: tagParam(params.get('sub'), true) ?? tagParam(tagValue, true) ?? 'all',
    });
  }
  // Stored tag/sub go through the same level guard as the query params, so a
  // stale or hand-edited blob degrades to 'all' instead of a dead filter.
  return withParentTag({
    q: stored.q || '',
    read: readFilterOf(stored.read),
    date: dateFilterOf(stored.date),
    tag: tagParam(stored.tag ?? null, false) ?? 'all',
    sub: tagParam(stored.sub ?? null, true) ?? 'all',
  });
}

/** Serialize the active filters to a query string (empty when all are default). */
function filterQuery(s: FilterState): string {
  const params = new URLSearchParams();
  if (s.q) params.set('q', s.q);
  if (s.read !== 'all') params.set('read', s.read);
  if (s.date !== 'all') params.set('date', s.date);
  if (s.tag !== 'all') params.set('tag', s.tag);
  if (s.sub !== 'all') params.set('sub', s.sub);
  return params.toString();
}

function syncUrl(s: FilterState, replace: boolean) {
  const qs = filterQuery(s);
  const url = location.pathname + (qs ? '?' + qs : '');
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

function saveStored(s: FilterState) {
  const persisted: storage.ListState = {
    q: s.q,
    read: s.read,
    date: s.date,
    tag: s.tag,
    sub: s.sub,
  };
  storage.setList(LIST_KEY, persisted);
}

export function Timelines({ initialIndex }: { initialIndex?: SearchEntry[] } = {}) {
  const { t, lang } = useLang();
  // Use the injected data on the first client render to match prerendered HTML.
  const [index, setIndex] = useState<SearchEntry[]>(() =>
    initialIndex || (typeof window !== 'undefined' ? window.__INDEX__ : undefined) || []
  );
  const [query, setQuery] = useState('');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [subFilter, setSubFilter] = useState<SubFilter>('all');
  const [mounted, setMounted] = useState(false);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(searchDebounce.current), []);

  // Load data + restore state from URL/localStorage on mount, wire popstate.
  useEffect(() => {
    setMounted(true);
    setIndex(initialIndex || window.__INDEX__ || []);
    const restore = () => {
      const s = loadState();
      setQuery(s.q);
      setReadFilter(s.read);
      setDateFilter(s.date);
      setTagFilter(s.tag);
      setSubFilter(s.sub);
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [initialIndex]);

  // Multi-term AND search (matches old app.js: split on whitespace, every term must hit).
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = index.filter((entry) => {
    const hay = entry.text.toLowerCase();
    const searchOk = terms.every((t) => hay.includes(t));
    // Before mount (and during hydration) localStorage isn't consulted, so the
    // read filter is a no-op until the client corrects it — keeps hydration matched.
    const isRead = mounted && getReadStateSync(entry.slug, lang);
    const readOk = readFilter === 'all' || (readFilter === 'read') === isRead;
    const dateOk = dateFilter === 'all' || dateBucket(entry.modified) === dateFilter;
    const tagOk = tagFilter === 'all' || entry.tags?.includes(tagFilter) === true;
    const subOk = subFilter === 'all' || entry.tags?.includes(subFilter) === true;
    return searchOk && readOk && dateOk && tagOk && subOk;
  });

  const resetKey =
    `${query}\u0000${readFilter}\u0000${dateFilter}\u0000${tagFilter}\u0000${subFilter}`;
  const { visibleCount, hasMore, sentinelRef, loadMore } = useInfiniteScroll(
    filtered.length,
    resetKey
  );
  const shown = filtered.slice(0, visibleCount);
  const remainder = filtered.slice(visibleCount);
  const atEnd = !hasMore && filtered.length > 0;

  // Chips carry the live search/read/date filters along so a click narrows the
  // current view instead of resetting it, and set the tag pair exactly like the
  // two selects do: a sub-category chip also selects its parent tag, a
  // top-level chip clears the sub-category.
  const tagChipHref = (id: TagId) => {
    const base = { q: query, read: readFilter, date: dateFilter };
    const next: FilterState = isSubTagId(id)
      ? { ...base, tag: tagParent(id) ?? tagFilter, sub: id }
      : { ...base, tag: id, sub: 'all' };
    return `?${filterQuery(next)}`;
  };

  const persist = (next: Partial<FilterState>, replace: boolean) => {
    const s: FilterState = {
      q: next.q ?? query,
      read: next.read ?? readFilter,
      date: next.date ?? dateFilter,
      tag: next.tag ?? tagFilter,
      sub: next.sub ?? subFilter,
    };
    syncUrl(s, replace);
    saveStored(s);
  };

  const onSearch = (v: string) => {
    setQuery(v);
    // Debounce URL writes on keystroke via replaceState, avoid spamming history.
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => persist({ q: v }, true), 300);
  };

  const onReadFilter = (f: ReadFilter) => {
    setReadFilter(f);
    persist({ read: f }, false);
  };

  const onDateFilter = (f: DateFilter) => {
    setDateFilter(f);
    persist({ date: f }, false);
  };

  // Choosing a tag clears the sub-category: any previous sub-category belonged
  // to the tag being replaced, so keeping it would leave a stale narrowing
  // (usually an empty view) behind the new choice.
  const onTagFilter = (tag: TagFilter) => {
    setTagFilter(tag);
    setSubFilter('all');
    persist({ tag, sub: 'all' }, false);
  };

  // Choosing a sub-category also selects its parent tag, so the two controls
  // always describe one coherent branch of the vocabulary. Clearing back to
  // 'all' leaves the parent selected — the user narrowed to it deliberately.
  // Reset clears every filter, the query string, and this view's saved slot —
  // so a later visit starts clean instead of restoring what was just cleared.
  const canReset =
    Boolean(query) ||
    readFilter !== 'all' ||
    dateFilter !== 'all' ||
    tagFilter !== 'all' ||
    subFilter !== 'all';

  const onReset = () => {
    clearTimeout(searchDebounce.current);
    setQuery('');
    setReadFilter('all');
    setDateFilter('all');
    setTagFilter('all');
    setSubFilter('all');
    storage.clearList(LIST_KEY);
    history.pushState(null, '', location.pathname);
  };

  const onSubFilter = (sub: SubFilter) => {
    const parent = sub === 'all' ? null : tagParent(sub);
    setSubFilter(sub);
    if (parent) {
      setTagFilter(parent);
      persist({ sub, tag: parent }, false);
    } else {
      persist({ sub }, false);
    }
  };

  return (
    <>
      <Header depth={1} />
      <main className="home">
        <h1>{t('allTimelines')}</h1>

        <input
          id="search"
          type="search"
          placeholder={t('searchPlaceholder')}
          autoComplete="off"
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          aria-label={t('searchAria')}
        />

        <label className="tag-filter-label">
          <span>{t('filterTagAria')}</span>
          <select
            value={tagFilter}
            onChange={(e) => onTagFilter(e.target.value as TagFilter)}
            aria-label={t('filterTagAria')}
          >
            <option value="all">{t('allTagsFilter')}</option>
            {topLevelTagIdsByName(lang).map((id) => (
              <option key={id} value={id}>{tagLabel(id, lang)}</option>
            ))}
          </select>
        </label>

        {/* Sub-categories get their own select rather than nesting in the one
            above, so each control offers exactly one level of the vocabulary. */}
        <label className="tag-filter-label">
          <span>{t('filterSubTagAria')}</span>
          <select
            value={subFilter}
            onChange={(e) => onSubFilter(e.target.value as SubFilter)}
            aria-label={t('filterSubTagAria')}
          >
            <option value="all">{t('allSubTagsFilter')}</option>
            {subTagIdsByName(lang).map((id) => (
              <option key={id} value={id}>{tagLabel(id, lang)}</option>
            ))}
          </select>
        </label>

        <ListFilters
          readFilter={readFilter}
          dateFilter={dateFilter}
          onReadFilter={onReadFilter}
          onDateFilter={onDateFilter}
          onReset={onReset}
          canReset={canReset}
        />

        <ul id="list" className="card-list" hidden={shown.length === 0}>
          {shown.map((entry) => (
            <ListItemWithRead
              key={entry.slug}
              slug={entry.slug}
              title={entry.title}
              updated={new Date(entry.modified)}
              tags={entry.tags}
              tagFilterHref={tagChipHref}
            />
          ))}
        </ul>

        {remainder.length > 0 && (
          <noscript>
            <ul className="card-list">
              {remainder.map((entry) => (
                <ListItemWithRead
                  key={entry.slug}
                  slug={entry.slug}
                  title={entry.title}
                  updated={new Date(entry.modified)}
                  tags={entry.tags}
                  tagFilterHref={tagChipHref}
                />
              ))}
            </ul>
          </noscript>
        )}

        <p id="no-matches" hidden={shown.length !== 0}>
          {t('noMatches')}
        </p>

        {hasMore && (
          <button
            type="button"
            className="visually-hidden"
            onClick={loadMore}
          >
            {t('loadMore')}
          </button>
        )}

        <div id="sentinel" ref={sentinelRef} aria-hidden="true" />

        {atEnd && (
          <p className="end-of-list" aria-hidden="true">
            {t('endOfList').replace('{total}', String(filtered.length))}
          </p>
        )}

        <p className="visually-hidden" role="status" aria-live="polite">
          {atEnd
            ? t('endOfList').replace('{total}', String(filtered.length))
            : t('showingCount')
                .replace('{shown}', String(shown.length))
                .replace('{total}', String(filtered.length))}
        </p>
      </main>
      <Footer />
      <ToTopFab />
    </>
  );
}
