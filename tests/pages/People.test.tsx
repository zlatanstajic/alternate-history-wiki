import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { People } from '../../src/pages/People';
import { triggerIntersection } from '../../vitest.setup';

// 30 people so the 24-item batch engages.
const people = Array.from({ length: 30 }, (_, i) => ({
  slug: i === 0 ? 'nikola-tesla' : i === 1 ? 'josip-broz-tito' : `person-${i}`,
  name: i === 0 ? 'nikola-tesla' : i === 1 ? 'josip-broz-tito' : `person-${i}`,
}));

function renderList() {
  return render(
    <LangProvider lang="en">
      <People initialPeople={people} />
    </LangProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('People page', () => {
  it('renders the initial batch of 24 people with only a visually-hidden load-more control and no end message', () => {
    renderList();
    expect(screen.getByRole('heading', { name: 'All People' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    const loadMore = screen.getByRole('button', { name: 'Load more' });
    expect(loadMore).toHaveClass('visually-hidden');
    expect(screen.getByText('Showing 24 of 30')).toBeInTheDocument();
    expect(screen.queryByText(/reached the end/)).toBeNull();
  });

  it('advances a batch via the visually-hidden keyboard Load more control', async () => {
    const user = userEvent.setup();
    renderList();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    const loadMore = screen.getByRole('button', { name: 'Load more' });
    loadMore.focus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('listitem').length).toBe(30);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  it('bakes items beyond the first batch into <noscript> for no-JS reachability (SSR)', () => {
    const html = renderToString(
      <LangProvider lang="en">
        <People initialPeople={people} />
      </LangProvider>
    );
    expect(html).toContain('<noscript>');
    for (let i = 2; i < 30; i++) expect(html).toContain(`person-${i}/`);
  });

  it('chain-loads through multiple batches on repeated intersection and stops at the end', () => {
    const big = Array.from({ length: 60 }, (_, i) => ({
      slug: `p-${i}`,
      name: `p-${i}`,
    }));
    render(
      <LangProvider lang="en">
        <People initialPeople={big} />
      </LangProvider>
    );
    expect(screen.getAllByRole('listitem').length).toBe(24);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(48);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(60);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(60);
  });

  it('links each person to its detail page', () => {
    renderList();
    const link = screen.getByRole('link', { name: 'nikola-tesla' });
    expect(link).toHaveAttribute('href', 'nikola-tesla/');
  });

  it('auto-loads the next batch and shows the end message when the sentinel intersects', () => {
    renderList();
    expect(screen.getAllByRole('listitem').length).toBe(24);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(30);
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
      expect(screen.getAllByRole('listitem').length).toBe(24);
      const loadMore = screen.getByRole('button', { name: 'Load more' });
      loadMore.focus();
      await user.keyboard('{Enter}');
      expect(screen.getAllByRole('listitem').length).toBe(30);
    } finally {
      globalThis.IntersectionObserver = saved;
    }
  });

  it('filters by name search', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'tesla');
    const items = screen.getAllByRole('listitem');
    expect(items.length).toBe(1);
    expect(within(items[0]).getByText('nikola-tesla')).toBeInTheDocument();
  });

  it('cancels pending search persistence when the page unmounts', () => {
    vi.useFakeTimers();
    const { unmount } = renderList();
    try {
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'tesla' } });
      expect(screen.getByRole('searchbox')).toHaveValue('tesla');
      unmount();
      window.history.pushState({}, '', '/timelines/');
      const storedBefore = localStorage.getItem('ahw:data');

      act(() => vi.advanceTimersByTime(300));

      expect(location.pathname).toBe('/timelines/');
      expect(location.search).toBe('');
      expect(localStorage.getItem('ahw:data')).toBe(storedBefore);
    } finally {
      unmount();
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('resets the visible window to 24 after auto-loading more then searching', async () => {
    const user = userEvent.setup();
    renderList();
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(30);
    // 'person' matches 28 of 30 (slugs person-2..person-29); window resets to 24.
    await user.type(screen.getByRole('searchbox'), 'person');
    expect(screen.getAllByRole('listitem').length).toBe(24);
    expect(screen.getByText('Showing 24 of 28')).toBeInTheDocument();
  });

  it('shows no-matches when nothing hits', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'zzzzz');
    expect(screen.getByText('No matches')).toBeVisible();
  });
});
