import React, { useEffect, useRef, useState } from 'react';
import { Header, Footer, ToTopFab } from '../components/Shell';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll';
import { useLang } from '../i18n/LangContext';
import * as storage from '../lib/storage';

interface PersonEntry {
  slug: string;
  name: string;
}

declare global {
  interface Window {
    __PEOPLE__?: PersonEntry[];
  }
}

interface ListState {
  q: string;
}

/** This view's slot in the per-view filter store. */
const LIST_KEY: storage.ListKey = 'people';

function loadStored(): Partial<ListState> {
  return storage.getList(LIST_KEY);
}

// URL query params win over localStorage, else defaults.
function loadState(): ListState {
  const params = new URLSearchParams(location.search);
  const stored = loadStored();
  const hasParams = [...params.keys()].length > 0;
  if (hasParams) {
    return {
      q: params.get('q') || '',
    };
  }
  return {
    q: stored.q || '',
  };
}

function syncUrl(s: ListState, replace: boolean) {
  const params = new URLSearchParams();
  if (s.q) params.set('q', s.q);
  const qs = params.toString();
  const url = location.pathname + (qs ? '?' + qs : '');
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

function saveStored(s: ListState) {
  storage.setList(LIST_KEY, s);
}

export function People({ initialPeople }: { initialPeople?: PersonEntry[] } = {}) {
  const { t } = useLang();
  // Use the injected data on the first client render to match prerendered HTML.
  const [people, setPeople] = useState<PersonEntry[]>(() =>
    initialPeople || (typeof window !== 'undefined' ? window.__PEOPLE__ : undefined) || []
  );
  const [query, setQuery] = useState('');
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(searchDebounce.current), []);

  // Load data + restore state from URL/localStorage on mount, wire popstate.
  useEffect(() => {
    setPeople(initialPeople || window.__PEOPLE__ || []);
    const restore = () => {
      const s = loadState();
      setQuery(s.q);
    };
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [initialPeople]);

  // Multi-term AND search on name only.
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = people.filter((p) => {
    const hay = p.name.toLowerCase();
    return terms.every((term) => hay.includes(term));
  });

  const { visibleCount, hasMore, sentinelRef, loadMore } = useInfiniteScroll(
    filtered.length,
    query
  );
  const shown = filtered.slice(0, visibleCount);
  const remainder = filtered.slice(visibleCount);
  const atEnd = !hasMore && filtered.length > 0;

  const persist = (next: Partial<ListState>, replace: boolean) => {
    const s: ListState = {
      q: next.q ?? query,
    };
    syncUrl(s, replace);
    saveStored(s);
  };

  const onSearch = (v: string) => {
    setQuery(v);
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => persist({ q: v }, true), 300);
  };

  return (
    <>
      <Header depth={1} />
      <main className="home">
        <h1>{t('allPeople')}</h1>

        <input
          id="search"
          type="search"
          placeholder={t('searchPeoplePlaceholder')}
          autoComplete="off"
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          aria-label={t('searchPeopleAria')}
        />

        <ul id="list" className="card-list" hidden={shown.length === 0}>
          {shown.map((p) => (
            <li key={p.slug}>
              <a href={`${p.slug}/`}>{p.name.split(' — ')[0]}</a>
            </li>
          ))}
        </ul>

        {remainder.length > 0 && (
          <noscript>
            <ul className="card-list">
              {remainder.map((p) => (
                <li key={p.slug}>
                  <a href={`${p.slug}/`}>{p.name.split(' — ')[0]}</a>
                </li>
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
