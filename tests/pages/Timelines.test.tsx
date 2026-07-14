import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { Timelines } from '../../src/pages/Timelines';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();

// 12 entries so the pager (PAGE_SIZE 10) engages. First two are recent.
const index = Array.from({ length: 12 }, (_, i) => ({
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
  it('renders first page of items and the pager', () => {
    renderList();
    expect(screen.getByRole('heading', { name: 'All Timelines' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBe(10);
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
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

  it('pages next and disables prev at start / next at end', async () => {
    const user = userEvent.setup();
    renderList();
    const prev = screen.getByRole('button', { name: 'Prev' });
    const next = screen.getByRole('button', { name: 'Next' });
    expect(prev).toBeDisabled();
    await user.click(next);
    expect(screen.getByText('2 / 2')).toBeInTheDocument();
    expect(next).toBeDisabled();
    await user.click(prev);
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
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
