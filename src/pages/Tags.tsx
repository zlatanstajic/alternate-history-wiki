import React, { useEffect, useRef, useState } from 'react';
import { Footer, Header, ToTopFab } from '../components/Shell';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLang } from '../i18n/LangContext';
import { timelineCountKey } from '../i18n/strings';
import * as storage from '../lib/storage';
import { tagPath } from '../lib/tags';
import type { TagId } from '../lib/tags';

export interface TagEntry {
  id: TagId;
  slug: string;
  name: string;
  /** Parent tag's localized name for a sub-category; absent on top-level tags. */
  parentName?: string;
  timelines: Array<{
    slug: string;
    title: string;
    modified: number;
    tags: readonly TagId[];
  }>;
}

declare global {
  interface Window {
    __TAGS__?: TagEntry[];
  }
}

/** This view's slot in the per-view filter store. */
const LIST_KEY: storage.ListKey = 'tags';

// URL query param wins over localStorage, else the default empty search.
function loadQuery(): string {
  const params = new URLSearchParams(location.search);
  if ([...params.keys()].length > 0) return params.get('q') || '';
  return storage.getList(LIST_KEY).q || '';
}

function persist(query: string) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : ''));
  storage.setList(LIST_KEY, { q: query });
}

export function Tags({ initialTags }: { initialTags?: TagEntry[] } = {}) {
  const { t, lang, intlLocale } = useLang();
  // Use the injected data on the first client render to match prerendered HTML.
  const [tags, setTags] = useState(() =>
    initialTags || (typeof window !== 'undefined' ? window.__TAGS__ : undefined) || []
  );
  const [query, setQuery] = useState('');
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    setTags(initialTags || window.__TAGS__ || []);
    const restore = () => setQuery(loadQuery());
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [initialTags]);

  useEffect(() => () => clearTimeout(searchDebounce.current), []);

  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  // Sub-categories match their parent's name too, so searching "sport" surfaces
  // Formula 1 alongside Sports, and they sort directly beneath that parent.
  const filtered = tags
    .filter((tag) => {
      const haystack = `${tag.name} ${tag.parentName ?? ''}`.toLocaleLowerCase();
      return terms.every((term) => haystack.includes(term));
    })
    .sort((a, b) => {
      const group = (a.parentName ?? a.name).localeCompare(b.parentName ?? b.name, intlLocale);
      if (group) return group;
      const depth = Number(Boolean(a.parentName)) - Number(Boolean(b.parentName));
      if (depth) return depth;
      return a.name.localeCompare(b.name, intlLocale);
    });
  // The canonical vocabulary (12 top-level tags plus 5 sport sub-categories) is
  // smaller than the 24-item batch, so the
  // window never actually engages today — kept deliberately for parity with the
  // sibling listings and to future-proof a larger vocabulary.
  const { visibleCount, hasMore, sentinelRef, loadMore } = useInfiniteScroll(
    filtered.length,
    query
  );
  const shown = filtered.slice(0, visibleCount);
  const remainder = filtered.slice(visibleCount);
  const atEnd = !hasMore && filtered.length > 0;

  const onSearch = (value: string) => {
    setQuery(value);
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => persist(value), 300);
  };

  const countText = (count: number) =>
    t(timelineCountKey(lang, count)).replace('{count}', String(count));

  const renderEntry = (tag: TagEntry) => (
    <li key={tag.id} className={tag.parentName ? 'tag-sub' : undefined}>
      {tag.parentName && <span className="tag-sub-marker" aria-hidden="true">↳</span>}
      {/* Sub-categories live under their parent, so the index links down two
          segments (sports/formula-1/) instead of one. */}
      <a href={`${tagPath(tag.id, lang).join('/')}/`}>
        {tag.parentName && <span className="visually-hidden">{`${tag.parentName}: `}</span>}
        {tag.name}
      </a>
      <span className="tag-count">{countText(tag.timelines.length)}</span>
    </li>
  );

  return (
    <>
      <Header depth={1} />
      <main className="home">
        <h1>{t('allTags')}</h1>
        <input
          id="search"
          type="search"
          placeholder={t('searchTagsPlaceholder')}
          autoComplete="off"
          value={query}
          onChange={(event) => onSearch(event.target.value)}
          aria-label={t('searchTagsAria')}
        />

        <ul id="list" className="card-list tag-index-list" hidden={shown.length === 0}>
          {shown.map(renderEntry)}
        </ul>
        {remainder.length > 0 && (
          <noscript><ul className="card-list tag-index-list">{remainder.map(renderEntry)}</ul></noscript>
        )}
        <p id="no-matches" hidden={shown.length !== 0}>{t('noMatches')}</p>
        {hasMore && (
          <button type="button" className="visually-hidden" onClick={loadMore}>{t('loadMore')}</button>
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
