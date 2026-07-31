import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within, act } from '@testing-library/react';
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
}));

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
});
