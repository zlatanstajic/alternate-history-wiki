import React, { useEffect, useRef, useState } from 'react';
import { Header, Footer, ToTopFab, ListItemWithRead } from '../components/Shell';
import { getReadStateSync } from '../hooks/useRead';
import { useLang } from '../i18n/LangContext';
import * as storage from '../lib/storage';

interface SearchEntry {
  slug: string;
  title: string;
  text: string;
  modified: number;
}

declare global {
  interface Window {
    __INDEX__?: SearchEntry[];
  }
}

type ReadFilter = 'all' | 'read' | 'unread';
type DateFilter = 'all' | 'week' | 'month' | 'older';

const PAGE_SIZE = 10;
const DAY = 24 * 60 * 60 * 1000;

function dateBucket(ts: number): DateFilter {
  const age = Date.now() - ts;
  if (age < 7 * DAY) return 'week';
  if (age < 30 * DAY) return 'month';
  return 'older';
}

interface ListState {
  q: string;
  read: ReadFilter;
  date: DateFilter;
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
      read: (params.get('read') as ReadFilter) || 'all',
      date: (params.get('date') as DateFilter) || 'all',
      page: Number(params.get('page')) || 1,
    };
  }
  return {
    q: stored.q || '',
    read: stored.read || 'all',
    date: stored.date || 'all',
    page: stored.page || 1,
  };
}

function syncUrl(s: ListState, replace: boolean) {
  const params = new URLSearchParams();
  if (s.q) params.set('q', s.q);
  if (s.read !== 'all') params.set('read', s.read);
  if (s.date !== 'all') params.set('date', s.date);
  if (s.page !== 1) params.set('page', String(s.page));
  const qs = params.toString();
  const url = location.pathname + (qs ? '?' + qs : '');
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
}

function saveStored(s: ListState) {
  storage.setList(s);
}

export function Timelines({ initialIndex }: { initialIndex?: SearchEntry[] } = {}) {
  const { t, lang } = useLang();
  const [index, setIndex] = useState<SearchEntry[]>(initialIndex || []);
  const [query, setQuery] = useState('');
  const [readFilter, setReadFilter] = useState<ReadFilter>('all');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [page, setPage] = useState(1); // 1-based, matching old app.js
  const [mounted, setMounted] = useState(false);
  const searchDebounce = useRef<ReturnType<typeof setTimeout>>();

  // Load data + restore state from URL/localStorage on mount, wire popstate.
  useEffect(() => {
    setMounted(true);
    setIndex(initialIndex || window.__INDEX__ || []);
    const restore = () => {
      const s = loadState();
      setQuery(s.q);
      setReadFilter(s.read);
      setDateFilter(s.date);
      setPage(s.page);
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
    return searchOk && readOk && dateOk;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(page, 1), totalPages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const persist = (next: Partial<ListState>, replace: boolean) => {
    const s: ListState = {
      q: next.q ?? query,
      read: next.read ?? readFilter,
      date: next.date ?? dateFilter,
      page: next.page ?? safePage,
    };
    syncUrl(s, replace);
    saveStored(s);
  };

  const onSearch = (v: string) => {
    setQuery(v);
    setPage(1);
    // Debounce URL writes on keystroke via replaceState, avoid spamming history.
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => persist({ q: v, page: 1 }, true), 300);
  };

  const onReadFilter = (f: ReadFilter) => {
    setReadFilter(f);
    setPage(1);
    persist({ read: f, page: 1 }, false);
  };

  const onDateFilter = (f: DateFilter) => {
    setDateFilter(f);
    setPage(1);
    persist({ date: f, page: 1 }, false);
  };

  const goPage = (p: number) => {
    setPage(p);
    persist({ page: p }, false);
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

        <div className="filters" role="group" aria-label="Filter by read state">
          {(['all', 'unread', 'read'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="filter-btn"
              data-filter={f}
              aria-pressed={readFilter === f}
              onClick={() => onReadFilter(f)}
            >
              {f === 'all' ? t('filterAll') : f === 'unread' ? t('filterUnread') : t('filterRead')}
            </button>
          ))}
        </div>

        <div className="filters" role="group" aria-label="Filter by date">
          {(['all', 'week', 'month', 'older'] as const).map((f) => (
            <button
              key={f}
              type="button"
              className="date-filter-btn"
              data-date-filter={f}
              aria-pressed={dateFilter === f}
              onClick={() => onDateFilter(f)}
            >
              {f === 'all' ? t('dateAny') : f === 'week' ? t('dateWeek') : f === 'month' ? t('dateMonth') : t('dateOlder')}
            </button>
          ))}
        </div>

        <ul id="list" className="card-list" hidden={paged.length === 0}>
          {paged.map((entry) => (
            <ListItemWithRead
              key={entry.slug}
              slug={entry.slug}
              title={entry.title}
              updated={new Date(entry.modified)}
            />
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
