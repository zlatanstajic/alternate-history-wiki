import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { Tags } from '../../src/pages/Tags';

const tags = [
  { id: 'technology' as const, slug: 'technology', name: 'Technology', timelines: [{ slug: 'b', title: 'B', modified: 2, tags: ['technology' as const] }] },
  { id: 'politics' as const, slug: 'politics', name: 'Politics', timelines: [{ slug: 'a', title: 'A', modified: 1, tags: ['politics' as const] }] },
];

beforeEach(() => {
  localStorage.clear();
  window.history.pushState({}, '', '/tags/');
});

describe('Tags page', () => {
  it('renders the searchable tag index and detail links', () => {
    render(<LangProvider lang="en"><Tags initialTags={tags} /></LangProvider>);
    expect(screen.getByRole('heading', { name: 'All Tags' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Politics/ })).toHaveAttribute('href', 'politics/');
    expect(screen.getAllByText('1 timeline')).toHaveLength(2);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Politics1 timeline',
      'Technology1 timeline',
    ]);
  });

  it('labels Serbian counts with the right plural form per bucket', () => {
    const buckets = [
      { id: 'space' as const, slug: 'svemir', name: 'Svemir', count: 1 },
      { id: 'sports' as const, slug: 'sport', name: 'Sport', count: 3 },
      { id: 'war' as const, slug: 'rat', name: 'Rat', count: 5 },
      { id: 'science' as const, slug: 'nauka', name: 'Nauka', count: 13 },
    ].map(({ id, slug, name, count }) => ({
      id,
      slug,
      name,
      timelines: Array.from({ length: count }, (_, i) => ({
        slug: `${slug}-${i}`,
        title: `T${i}`,
        modified: i,
        tags: [id] as const,
      })),
    }));
    render(<LangProvider lang="sr"><Tags initialTags={buckets} /></LangProvider>);
    expect(screen.getByText('1 hronologija')).toBeInTheDocument();
    expect(screen.getByText('3 hronologije')).toBeInTheDocument();
    expect(screen.getByText('5 hronologija')).toBeInTheDocument();
    expect(screen.getByText('13 hronologija')).toBeInTheDocument();
  });

  it('nests sport sub-categories directly under their parent tag', () => {
    const hierarchical = [
      ...tags,
      { id: 'sports' as const, slug: 'sports', name: 'Sports', timelines: [{ slug: 'c', title: 'C', modified: 3, tags: ['sports' as const] }] },
      { id: 'formula-1' as const, slug: 'formula-1', name: 'Formula 1', parentName: 'Sports', timelines: [{ slug: 'c', title: 'C', modified: 3, tags: ['sports' as const, 'formula-1' as const] }] },
    ];
    render(<LangProvider lang="en"><Tags initialTags={hierarchical} /></LangProvider>);
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Politics1 timeline',
      'Sports1 timeline',
      '↳Sports: Formula 11 timeline',
      'Technology1 timeline',
    ]);
    expect(items[2]).toHaveClass('tag-sub');
    expect(items[1]).not.toHaveClass('tag-sub');
    expect(screen.getByRole('link', { name: 'Sports:Formula 1' })).toHaveAttribute(
      'href',
      'sports/formula-1/'
    );
  });

  it('matches sub-categories on their parent name too', async () => {
    const user = userEvent.setup();
    const hierarchical = [
      ...tags,
      { id: 'formula-1' as const, slug: 'formula-1', name: 'Formula 1', parentName: 'Sports', timelines: [{ slug: 'c', title: 'C', modified: 3, tags: ['sports' as const, 'formula-1' as const] }] },
    ];
    render(<LangProvider lang="en"><Tags initialTags={hierarchical} /></LangProvider>);
    await user.type(screen.getByRole('searchbox'), 'sport');
    expect(screen.getByRole('link', { name: 'Sports:Formula 1' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Politics/ })).not.toBeInTheDocument();
  });

  it('saves its search to its own storage slot and restores it', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<LangProvider lang="en"><Tags initialTags={tags} /></LangProvider>);
    await user.type(screen.getByRole('searchbox'), 'tech');
    // Debounced write (300ms) — advance past it.
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(JSON.parse(localStorage.getItem('ahw:data')!).lists.tags.q).toBe('tech');

    // Revisit with a bare URL: the saved search comes back.
    unmount();
    window.history.pushState({}, '', '/tags/');
    render(<LangProvider lang="en"><Tags initialTags={tags} /></LangProvider>);
    expect(screen.getByRole('searchbox')).toHaveValue('tech');
    expect(screen.queryByRole('link', { name: /Politics/ })).not.toBeInTheDocument();
  });

  it('lets a URL query override the saved search', () => {
    localStorage.setItem(
      'ahw:data',
      JSON.stringify({ v: 1, lang: 'en', read: { en: [], sr: [] }, lists: { tags: { q: 'tech' } } })
    );
    window.history.pushState({}, '', '/tags/?q=politics');
    render(<LangProvider lang="en"><Tags initialTags={tags} /></LangProvider>);
    expect(screen.getByRole('searchbox')).toHaveValue('politics');
  });

  it('filters tags by localized display name', async () => {
    const user = userEvent.setup();
    render(<LangProvider lang="en"><Tags initialTags={tags} /></LangProvider>);
    await user.type(screen.getByRole('searchbox'), 'tech');
    expect(screen.queryByRole('link', { name: /Politics/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Technology/ })).toBeInTheDocument();
  });
});
