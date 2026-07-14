import React, { useEffect, useRef, useState } from 'react';
import { Header, Footer, ToTopFab } from '../components/Shell';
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

const PAGE_SIZE = 10;

interface ListState {
  q: string;
  page: number;
}

function loadStored(): Partial<ListState> {
  return storage.getList();
}

// URL query params win over localStorage, else defaults.
function loadState(): ListState {
  const params = new URLSearchParams(location.search);
  const stored = loadStored();
  const hasParams = [...params.keys()].length > 0;
  if (hasParams) {
    return {
      q: params.get('q') || '',
      page: Number(params.get('page')) || 1,
    };
  }
  return {
    q: stored.q || '',
    page: stored.page || 1,
  };
}

function syncUrl(s: ListState, replace: boolean) {
  const params = new URLSearchParams();
  if (s.q) params.set('q', s.q);
  if (s.page !== 1) params.set('page', String(s.page));
  const qs = params.toString();
  const url = location.pathname + (qs ? '?' + qs : '');
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

function saveStored(s: ListState) {
  storage.setList(s);
}

export function People({ initialPeople }: { initialPeople?: PersonEntry[] } = {}) {
  const { t } = useLang();
  const [people, setPeople] = useState<PersonEntry[]>(initialPeople || []);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1); // 1-based
  const searchDebounce = useRef<ReturnType<typeof setTimeout>>();

  // Load data + restore state from URL/localStorage on mount, wire popstate.
  useEffect(() => {
    setPeople(initialPeople || window.__PEOPLE__ || []);
    const restore = () => {
      const s = loadState();
      setQuery(s.q);
      setPage(s.page);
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

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const persist = (next: Partial<ListState>, replace: boolean) => {
    const s: ListState = {
      q: next.q ?? query,
      page: next.page ?? safePage,
    };
    syncUrl(s, replace);
    saveStored(s);
  };

  const onSearch = (v: string) => {
    setQuery(v);
    setPage(1);
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => persist({ q: v, page: 1 }, true), 300);
  };

  const goPage = (p: number) => {
    setPage(p);
    persist({ page: p }, false);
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

        <ul id="list" className="card-list" hidden={paged.length === 0}>
          {paged.map((p) => (
            <li key={p.slug}>
              <a href={`${p.slug}/`}>{p.name.split(' — ')[0]}</a>
            </li>
          ))}
        </ul>

        <p id="no-matches" hidden={paged.length !== 0}>
          {t('noMatches')}
        </p>

        <nav id="pager" hidden={totalPages <= 1}>
          <button
            type="button"
            id="pager-prev"
            onClick={() => goPage(safePage - 1)}
            disabled={safePage === 1}
          >
            {t('pagerPrev')}
          </button>
          <span id="pager-info">
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            id="pager-next"
            onClick={() => goPage(safePage + 1)}
            disabled={safePage === totalPages}
          >
            {t('pagerNext')}
          </button>
        </nav>
      </main>
      <Footer />
      <ToTopFab />
    </>
  );
}
