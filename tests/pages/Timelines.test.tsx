import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { Timelines } from '../../src/pages/Timelines';
import { triggerIntersection } from '../../vitest.setup';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

// 30 entries so the 24-item batch engages. First two are recent + named.
const index = Array.from({ length: 30 }, (_, i) => ({
  slug: `slug-${i}`,
  title: i === 0 ? 'Roman Empire Survives' : i === 1 ? 'Byzantine Revival' : `Timeline ${i}`,
  text:
    i === 0
      ? 'roman empire survives forever'
      : i === 1
        ? 'byzantine revival empire'
        : `body text ${i}`,
  modified: i === 0 ? now - 2 * DAY : i === 1 ? now - 10 * DAY : now - 200 * DAY,
  tags: i % 2 === 0 ? ['politics'] as const : ['technology'] as const,
}));

// Sports entries for the sub-category filter: one Formula 1, one Tennis, one
// bare sports timeline with no sub-category.
const sportsIndex = [
  { slug: 'f1', title: 'Massa Title', text: 'massa title', modified: now, tags: ['sports', 'formula-1'] as const },
  { slug: 'tennis', title: 'Fifth Set', text: 'fifth set', modified: now, tags: ['sports', 'tennis'] as const },
  { slug: 'plain', title: 'Olympic Boycott', text: 'olympic boycott', modified: now, tags: ['sports', 'politics'] as const },
];

function renderList() {
  return render(
    <LangProvider lang="en">
      <Timelines initialIndex={index} />
    </LangProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('Timelines page', () => {
  it('renders the initial batch of 24 items with only a visually-hidden load-more control and no end message', () => {
    renderList();
    expect(screen.getByRole('heading', { name: 'All Timelines' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    // The "Load more" control exists for keyboard/SR users but is visually hidden
    // (no visible button for sighted mouse users).
    const loadMore = screen.getByRole('button', { name: 'Load more' });
    expect(loadMore).toHaveClass('visually-hidden');
    expect(screen.getByText('Showing 24 of 30')).toBeInTheDocument();
    // End-of-list indicator absent while more remain to load.
    expect(screen.queryByText(/reached the end/)).toBeNull();
    expect(
      within(screen.getByRole('combobox', { name: 'Filter by tag' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual([
      'All tags',
      'Culture',
      'Diplomacy',
      'Economy',
      'Politics',
      'Religion',
      'Revolution',
      'Science',
      'Society',
      'Space',
      'Sports',
      'Technology',
      'War',
    ]);
    // Sub-categories live in their own select, one level per control.
    expect(
      within(screen.getByRole('combobox', { name: 'Filter by sub-category' }))
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual([
      'All sub-categories',
      'Basketball',
      'Football',
      'Formula 1',
      'MotoGP',
      'Tennis',
    ]);
  });

  it('advances a batch via the visually-hidden keyboard Load more control', async () => {
    const user = userEvent.setup();
    renderList();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    const loadMore = screen.getByRole('button', { name: 'Load more' });
    loadMore.focus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('listitem').length).toBe(30);
    // Reached the end: control gone, end message shown.
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('bakes items beyond the first batch into <noscript> for no-JS reachability (SSR)', () => {
    const html = renderToString(
      <LangProvider lang="en">
        <Timelines initialIndex={index} />
      </LangProvider>
    );
    expect(html).toContain('<noscript>');
    // Every slug (24 visible + 6 in the noscript remainder) is present in the
    // static HTML, so no item is unreachable without JS.
    for (let i = 0; i < 30; i++) expect(html).toContain(`slug-${i}/`);
  });

  it('chain-loads through multiple batches on repeated intersection and stops at the end', () => {
    const big = Array.from({ length: 60 }, (_, i) => ({
      slug: `s-${i}`,
      title: `T ${i}`,
      text: `t ${i}`,
      modified: now - 200 * DAY,
    }));
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={big} />
      </LangProvider>
    );
    expect(screen.getAllByRole('listitem').length).toBe(24);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(48);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(60);
    // No runaway: further intersections past the end do nothing.
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(60);
  });

  it('auto-loads the next batch and shows the end message when the sentinel intersects', () => {
    renderList();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(30);
    // Visible end-of-list indicator + aria-live announcement of the full count
    // (both the visible <p> and the status region carry the text).
    expect(
      screen.getAllByText("You've reached the end — showing all 30 results").length
    ).toBe(2);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent("You've reached the end — showing all 30 results");
  });

  it('keeps the 24 window and advances via the keyboard control when IntersectionObserver is unavailable', async () => {
    const saved = globalThis.IntersectionObserver;
    // @ts-expect-error simulate a legacy/no-observer environment
    delete globalThis.IntersectionObserver;
    try {
      const user = userEvent.setup();
      renderList();
      // No observer, no flash: first render is the 24-item batch.
      expect(screen.getAllByRole('listitem').length).toBe(24);
      // Keyboard-only visitors can still reach the rest via the hidden control.
      const loadMore = screen.getByRole('button', { name: 'Load more' });
      loadMore.focus();
      await user.keyboard('{Enter}');
      expect(screen.getAllByRole('listitem').length).toBe(30);
    } finally {
      globalThis.IntersectionObserver = saved;
    }
  });

  it('filters by single search term', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'byzantine');
    const items = screen.getAllByRole('listitem');
    expect(items.length).toBe(1);
    expect(within(items[0]).getByText('Byzantine Revival')).toBeInTheDocument();
  });

  it('supports multi-term AND search', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'roman survives');
    expect(screen.getAllByRole('listitem').length).toBe(1);
    expect(screen.getByText('Roman Empire Survives')).toBeInTheDocument();
  });

  it('cancels pending search persistence when the page unmounts', () => {
    vi.useFakeTimers();
    const { unmount } = renderList();
    try {
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'roman survives' } });
      expect(screen.getByRole('searchbox')).toHaveValue('roman survives');
      unmount();
      window.history.pushState({}, '', '/people/');
      const storedBefore = localStorage.getItem('ahw:data');

      act(() => vi.advanceTimersByTime(300));

      expect(location.pathname).toBe('/people/');
      expect(location.search).toBe('');
      expect(localStorage.getItem('ahw:data')).toBe(storedBefore);
    } finally {
      unmount();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('shows no-matches when nothing hits', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'zzzzz');
    expect(screen.getByText('No matches')).toBeVisible();
  });

  it('resets the visible window to 24 after auto-loading more then searching', async () => {
    const user = userEvent.setup();
    renderList();
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(30);
    // A search that matches everything ('body' hits 28 of 30) resets the window.
    await user.type(screen.getByRole('searchbox'), 'body');
    expect(screen.getAllByRole('listitem').length).toBe(24);
    expect(screen.getByText('Showing 24 of 28')).toBeInTheDocument();
  });

  it('applies the date filter', async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole('button', { name: 'This week' }));
    // Only slug-0 is within a week.
    expect(screen.getAllByRole('listitem').length).toBe(1);
    expect(screen.getByText('Roman Empire Survives')).toBeInTheDocument();
  });

  it('applies the read filter after marking an item read', async () => {
    const user = userEvent.setup();
    renderList();
    // Mark the first item read via its toggle button.
    const firstItem = screen.getAllByRole('listitem')[0];
    await user.click(within(firstItem).getByRole('button', { name: /Mark as read/ }));
    await user.click(screen.getByRole('button', { name: 'Read' }));
    const items = screen.getAllByRole('listitem');
    expect(items.length).toBe(1);
  });

  it('validates and combines the tag query filter with search and date filters', async () => {
    window.history.pushState({}, '', '/timelines/?tag=politics');
    const user = userEvent.setup();
    renderList();
    expect(screen.getAllByRole('listitem')).toHaveLength(15);
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('politics');

    await user.type(screen.getByRole('searchbox'), 'roman');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('ignores an unknown tag query value', () => {
    window.history.pushState({}, '', '/timelines/?tag=not-real');
    renderList();
    expect(screen.getAllByRole('listitem')).toHaveLength(24);
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('all');
  });

  it('resets infinite scroll when the tag filter changes', async () => {
    const user = userEvent.setup();
    renderList();
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem')).toHaveLength(30);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by tag' }), 'politics');
    expect(screen.getAllByRole('listitem')).toHaveLength(15);
  });

  it('links card tag chips to the canonical listing filter query', () => {
    renderList();
    const firstItem = screen.getAllByRole('listitem')[0];
    expect(within(firstItem).getByRole('link', { name: 'Politics' })).toHaveAttribute(
      'href',
      '?tag=politics'
    );
  });

  it('keeps the active search/read/date filters in the card tag chip href', async () => {
    const user = userEvent.setup();
    renderList();
    // Mark the recent Roman entry read so the read filter keeps it visible.
    const firstItem = screen.getAllByRole('listitem')[0];
    await user.click(within(firstItem).getByRole('button', { name: /Mark as read/ }));
    await user.click(screen.getByRole('button', { name: 'Read' }));
    await user.click(screen.getByRole('button', { name: 'This week' }));
    await user.type(screen.getByRole('searchbox'), 'roman survives');

    const item = screen.getAllByRole('listitem')[0];
    expect(within(item).getByRole('link', { name: 'Politics' })).toHaveAttribute(
      'href',
      '?q=roman+survives&read=read&date=week&tag=politics'
    );
  });

  it('filters by sub-category and combines it with the tag filter', async () => {
    const user = userEvent.setup();
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by sub-category' }),
      'formula-1'
    );
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['f1']);
    // Picking a sub-category selects its parent tag too.
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(location.search).toBe('?tag=sports&sub=formula-1');

    // Choosing a tag clears the sub-category, so no stale narrowing survives.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by tag' }), 'politics');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('all');
    expect(location.search).toBe('?tag=politics');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['plain']);
  });

  it('clears the sub-category filter when a tag chip is clicked', () => {
    window.history.pushState({}, '', '/timelines/?tag=sports&sub=formula-1');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    const item = screen.getAllByRole('listitem')[0];
    // The Sports chip drops ?sub= rather than carrying the active sub-category.
    expect(within(item).getByRole('link', { name: 'Sports' })).toHaveAttribute(
      'href',
      '?tag=sports'
    );
  });

  it('restores the sub-category filter from the query string', () => {
    window.history.pushState({}, '', '/timelines/?sub=tennis');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('tennis');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['tennis']);
  });

  it('keeps each filter to its own level of the vocabulary', () => {
    // A top-level ID in ?sub= is ignored; a sub-category ID in ?tag= (an older
    // link) is redirected into the sub-category filter.
    window.history.pushState({}, '', '/timelines/?tag=formula-1&sub=politics');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    // ...and the redirected sub-category pulls its parent into the tag filter.
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('formula-1');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['f1']);
  });

  it('routes a sub-category chip to the sub-category filter plus its parent tag', () => {
    // No tag filter is active, so the parent in the href can only come from the
    // chip's own ID; the live search term rides along unchanged.
    window.history.pushState({}, '', '/timelines/?q=massa');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    const item = screen.getAllByRole('listitem')[0];
    expect(within(item).getByRole('link', { name: 'Formula 1' })).toHaveAttribute(
      'href',
      '?q=massa&tag=sports&sub=formula-1'
    );
  });

  it('builds each chip href from its own level plus the live filters', () => {
    window.history.pushState({}, '', '/timelines/?tag=sports');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    const item = screen.getAllByRole('listitem')[0];
    expect(within(item).getByRole('link', { name: 'Formula 1' })).toHaveAttribute(
      'href',
      '?tag=sports&sub=formula-1'
    );
    expect(within(item).getByRole('link', { name: 'Sports' })).toHaveAttribute(
      'href',
      '?tag=sports'
    );
  });

  it('overrides an unrelated tag filter when a sub-category is picked', async () => {
    window.history.pushState({}, '', '/timelines/?tag=politics');
    const user = userEvent.setup();
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by sub-category' }),
      'formula-1'
    );
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(location.search).toBe('?tag=sports&sub=formula-1');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['f1']);
  });

  it('keeps the parent tag selected when the sub-category is cleared', async () => {
    const user = userEvent.setup();
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    const subSelect = screen.getByRole('combobox', { name: 'Filter by sub-category' });
    await user.selectOptions(subSelect, 'tennis');
    await user.selectOptions(subSelect, 'all');
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(location.search).toBe('?tag=sports');
    // Back to every sports timeline, sub-categorized or not.
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('fills in the parent tag for a sub-category-only link', () => {
    window.history.pushState({}, '', '/timelines/?sub=tennis');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('tennis');
  });

  it('leaves an explicitly contradictory tag param alone', () => {
    // An authored link naming both levels keeps what it says, so the honest
    // zero-result combination stays reachable.
    window.history.pushState({}, '', '/timelines/?tag=politics&sub=formula-1');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('politics');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
  });

  it('persists the tag and sub-category filters to localStorage', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by tag' }), 'sports');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by sub-category' }),
      'tennis'
    );
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists.timelines).toMatchObject({
      tag: 'sports',
      sub: 'tennis',
    });

    // Revisit with a bare URL: both filters come back from the stored blob.
    unmount();
    window.history.pushState({}, '', '/timelines/');
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('sports');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('tennis');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['tennis']);
  });

  it('resets every filter, the query string, and the saved slot', async () => {
    const user = userEvent.setup();
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    // Drive the filters through the UI so the saved slot really gets written.
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Filter by sub-category' }),
      'formula-1'
    );
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists.timelines).toBeDefined();

    const reset = screen.getByRole('button', { name: 'Reset filters' });
    expect(reset).toBeEnabled();
    await user.click(reset);
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('all');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('all');
    expect(screen.getByRole('button', { name: 'Any time' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(location.search).toBe('');
    // The saved slot is gone, so a later visit starts clean too.
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists.timelines).toBeUndefined();
    expect(reset).toBeDisabled();
  });

  it('disables the reset button while every filter sits at its default', () => {
    renderList();
    expect(screen.getByRole('button', { name: 'Reset filters' })).toBeDisabled();
  });

  it('degrades stored filter values that are not of their control level', () => {
    localStorage.setItem(
      'ahw:data',
      JSON.stringify({ v: 1, lang: 'en', theme: 'auto', read: { en: [], sr: [] },
        lists: { timelines: { q: '', read: 'all', date: 'all', tag: 'formula-1', sub: 'nonsense' } } })
    );
    render(
      <LangProvider lang="en">
        <Timelines initialIndex={sportsIndex} />
      </LangProvider>
    );
    expect(screen.getByRole('combobox', { name: 'Filter by tag' })).toHaveValue('all');
    expect(screen.getByRole('combobox', { name: 'Filter by sub-category' })).toHaveValue('all');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('swaps only the tag when a chip is clicked from an existing tag filter', () => {
    window.history.pushState({}, '', '/timelines/?q=body&tag=technology');
    renderList();
    const item = screen.getAllByRole('listitem')[0];
    // Chip href replaces the active tag but preserves the search term.
    expect(within(item).getByRole('link', { name: 'Technology' })).toHaveAttribute(
      'href',
      '?q=body&tag=technology'
    );
  });
});
