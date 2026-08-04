import { describe, it, expect, beforeEach } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { Tag } from '../../src/pages/Tag';
import { triggerIntersection } from '../../vitest.setup';

const tag = {
  id: 'politics' as const,
  slug: 'politics',
  name: 'Politics',
  timelines: [{
    slug: 'alpha',
    title: 'Alpha',
    modified: Date.parse('2026-01-01T00:00:00Z'),
    tags: ['politics', 'war'] as const,
  }],
};

// 30 tagged timelines so the 24-item window engages.
const bigTag = {
  ...tag,
  timelines: Array.from({ length: 30 }, (_, i) => ({
    slug: `slug-${i}`,
    title: `Timeline ${i}`,
    modified: Date.parse('2026-01-01T00:00:00Z'),
    tags: ['politics'] as const,
  })),
};

// Three timelines spread across the date buckets, for the filter tests.
const DAY = 24 * 60 * 60 * 1000;
const mixedTag = {
  ...tag,
  timelines: [
    { slug: 'alpha', title: 'Alpha', modified: Date.now() - 90 * DAY, tags: ['politics'] as const },
    { slug: 'beta', title: 'Beta', modified: Date.now() - 15 * DAY, tags: ['politics'] as const },
    { slug: 'fresh', title: 'Fresh', modified: Date.now() - 2 * DAY, tags: ['politics'] as const },
  ],
};

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/tags/politics/');
});

describe('Tag page', () => {
  it('renders tagged timelines with timeline and localized tag links', () => {
    render(<LangProvider lang="en"><Tag initialData={tag} /></LangProvider>);
    expect(screen.getByRole('main')).toHaveClass('home', 'tag-detail');
    expect(screen.getByRole('main')).not.toHaveClass('timeline');
    expect(screen.getByRole('heading', { name: 'Politics' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '../../timelines/alpha/'
    );
    expect(screen.getByRole('link', { name: 'War' })).toHaveAttribute(
      'href',
      '../../tags/war/'
    );
  });

  it('prints the tag name once, as the only heading', () => {
    render(<LangProvider lang="en"><Tag initialData={tag} /></LangProvider>);
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Politics']);
    expect(screen.queryByText(/Timelines tagged/)).toBeNull();
  });

  it('links a parent tag down to the sub-categories its timelines use', () => {
    const sportsTag = {
      id: 'sports' as const,
      slug: 'sports',
      name: 'Sports',
      timelines: [{
        slug: 'massa',
        title: 'Massa',
        modified: Date.parse('2026-01-01T00:00:00Z'),
        tags: ['sports', 'formula-1', 'culture'] as const,
      }],
    };
    render(<LangProvider lang="en"><Tag initialData={sportsTag} /></LangProvider>);
    expect(screen.getByText('Sub-categories')).toBeInTheDocument();
    const subLinks = within(screen.getByText('Sub-categories').parentElement!)
      .getAllByRole('link');
    expect(subLinks.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Formula 1', '../../tags/sports/formula-1/'],
    ]);
    expect(screen.queryByText('Tag')).toBeNull();
  });

  it('links a sub-category tag back up to its parent as a labelled chip', () => {
    const f1Tag = {
      id: 'formula-1' as const,
      slug: 'formula-1',
      name: 'Formula 1',
      parentName: 'Sports',
      timelines: [{
        slug: 'massa',
        title: 'Massa',
        modified: Date.parse('2026-01-01T00:00:00Z'),
        tags: ['sports', 'formula-1'] as const,
      }],
    };
    render(<LangProvider lang="en"><Tag initialData={f1Tag} /></LangProvider>);
    // Same shape as the Sports page's sub-categories row: label plus chip.
    const parentRow = screen.getByText('Tag').parentElement!;
    expect(parentRow).toHaveClass('tag-sub-links', 'tag-parent-link');
    const links = within(parentRow).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Sports', '../../../tags/sports/'],
    ]);
    expect(links[0]).toHaveClass('tag-chip');
    expect(links[0]).not.toHaveClass('tag-chip-sub');
    expect(screen.queryByText('Sub-categories')).toBeNull();
  });

  it('links out one level deeper from a nested sub-category page', () => {
    const f1Tag = {
      id: 'formula-1' as const,
      slug: 'formula-1',
      name: 'Formula 1',
      parentName: 'Sports',
      timelines: [{
        slug: 'massa',
        title: 'Massa',
        modified: Date.parse('2026-01-01T00:00:00Z'),
        tags: ['sports', 'formula-1'] as const,
      }],
    };
    render(<LangProvider lang="en"><Tag initialData={f1Tag} /></LangProvider>);
    // /tags/sports/formula-1/ is three segments deep, so every outbound link
    // climbs three levels — including the nav in the header.
    expect(screen.getByRole('link', { name: 'Massa' })).toHaveAttribute(
      'href',
      '../../../timelines/massa/'
    );
    // Two "Sports" links exist now (the parent chip and the card's own chip);
    // both must climb the same three levels.
    expect(
      screen.getAllByRole('link', { name: 'Sports' }).map((link) => link.getAttribute('href'))
    ).toEqual(['../../../tags/sports/', '../../../tags/sports/']);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '../../../');
  });

  it('omits both hierarchy rows on a plain top-level tag', () => {
    render(<LangProvider lang="en"><Tag initialData={tag} /></LangProvider>);
    expect(screen.queryByText('Sub-categories')).toBeNull();
    expect(screen.queryByText('Tag')).toBeNull();
  });

  it('shows not-found without tag data', () => {
    render(<LangProvider lang="en"><Tag /></LangProvider>);
    expect(screen.getByText('Tag not found')).toBeInTheDocument();
  });

  it('windows the tagged list to the first batch with a hidden load-more control', () => {
    render(<LangProvider lang="en"><Tag initialData={bigTag} /></LangProvider>);
    expect(screen.getAllByRole('listitem').length).toBe(24);
    expect(screen.getByRole('button', { name: 'Load more' })).toHaveClass('visually-hidden');
    expect(screen.getByRole('status')).toHaveTextContent('Showing 24 of 30');
    expect(screen.queryByText(/reached the end/)).toBeNull();
  });

  it('advances a batch via the keyboard load-more control and announces the end', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={bigTag} /></LangProvider>);
    const loadMore = screen.getByRole('button', { name: 'Load more' });
    loadMore.focus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('listitem').length).toBe(30);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    // Visible .end-of-list indicator + the aria-live status region.
    expect(screen.getAllByText("You've reached the end — showing all 30 results").length).toBe(2);
    expect(screen.getByRole('status')).toHaveTextContent(
      "You've reached the end — showing all 30 results"
    );
  });

  it('auto-loads the next batch when the sentinel intersects', () => {
    render(<LangProvider lang="en"><Tag initialData={bigTag} /></LangProvider>);
    expect(screen.getAllByRole('listitem').length).toBe(24);
    act(() => triggerIntersection());
    expect(screen.getAllByRole('listitem').length).toBe(30);
  });

  it('bakes items beyond the first batch into <noscript> for no-JS reachability (SSR)', () => {
    const html = renderToString(
      <LangProvider lang="en"><Tag initialData={bigTag} /></LangProvider>
    );
    expect(html).toContain('<noscript>');
    for (let i = 0; i < 30; i++) expect(html).toContain(`slug-${i}/`);
  });

  it('renders the same search + read/date filter controls as the listing, minus the tag select', () => {
    render(<LangProvider lang="en"><Tag initialData={tag} /></LangProvider>);
    expect(screen.getByRole('searchbox', { name: 'Search timelines' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Filter by read state' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Filter by date' })).toBeInTheDocument();
    // A tag page is already scoped to one tag, so the tag <select> is omitted.
    expect(screen.queryByRole('combobox', { name: 'Filter by tag' })).toBeNull();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Any time' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters the tagged list by title search', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    await user.type(screen.getByRole('searchbox'), 'alpha');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox'));
    await user.type(screen.getByRole('searchbox'), 'nothing');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('No matches')).toBeVisible();
  });

  it('applies the date filter to the tagged list', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['fresh']);
    await user.click(screen.getByRole('button', { name: 'Over a month ago' }));
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['alpha']);
  });

  it('applies the read filter after marking an item read', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    const firstItem = screen.getAllByRole('listitem')[0];
    await user.click(within(firstItem).getByRole('button', { name: /Mark as read/ }));
    await user.click(screen.getByRole('button', { name: 'Read' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Unread' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('resets its filters, query string and saved slot', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    await user.type(screen.getByRole('searchbox'), 'alpha');
    await user.click(screen.getByRole('button', { name: 'Over a month ago' }));
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists['tag:politics']).toBeDefined();

    const reset = screen.getByRole('button', { name: 'Reset filters' });
    expect(reset).toBeEnabled();
    await user.click(reset);
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Any time' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(location.search).toBe('');
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists['tag:politics']).toBeUndefined();
    expect(reset).toBeDisabled();
  });

  it('keeps each tag page filters in its own slot', async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Over a month ago' }));
    unmount();

    // A different tag page must not inherit the politics page's date filter.
    window.history.pushState({}, '', '/tags/sports/');
    const sportsTag = {
      id: 'sports' as const,
      slug: 'sports',
      name: 'Sports',
      timelines: [{
        slug: 'massa',
        title: 'Massa',
        modified: Date.now(),
        tags: ['sports'] as const,
      }],
    };
    render(<LangProvider lang="en"><Tag initialData={sportsTag} /></LangProvider>);
    expect(screen.getByRole('button', { name: 'Any time' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('mirrors the active filters into the query string', async () => {
    window.history.pushState({}, '', '/tags/politics/');
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    await user.click(screen.getByRole('button', { name: 'This week' }));
    expect(location.search).toBe('?date=week');
    await user.click(screen.getByRole('button', { name: 'Any time' }));
    expect(location.search).toBe('');
  });

  it('restores filters from the query string on mount', () => {
    window.history.pushState({}, '', '/tags/politics/?date=older');
    render(<LangProvider lang="en"><Tag initialData={mixedTag} /></LangProvider>);
    expect(screen.getByRole('button', { name: 'Over a month ago' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('listitem').map((item) => item.dataset.slug)).toEqual(['alpha']);
  });

  it('keeps the hierarchy rows visible when a filter hides every timeline', async () => {
    const user = userEvent.setup();
    const sportsTag = {
      id: 'sports' as const,
      slug: 'sports',
      name: 'Sports',
      timelines: [{
        slug: 'massa',
        title: 'Massa',
        modified: Date.parse('2026-01-01T00:00:00Z'),
        tags: ['sports', 'formula-1'] as const,
      }],
    };
    render(<LangProvider lang="en"><Tag initialData={sportsTag} /></LangProvider>);
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    expect(screen.getByText('Sub-categories')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Formula 1' })).toBeInTheDocument();
  });

  it('omits the load-more control when the tag fits in one batch', () => {
    render(<LangProvider lang="en"><Tag initialData={tag} /></LangProvider>);
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(
      "You've reached the end — showing all 1 results"
    );
    // Both the visible aria-hidden indicator and the status region carry the text.
    const [visible] = within(screen.getByRole('main')).getAllByText(/reached the end/);
    expect(visible).toHaveClass('end-of-list');
  });
});
