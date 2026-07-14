import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { People } from '../../src/pages/People';

// 12 people so the pager (PAGE_SIZE 10) engages.
const people = Array.from({ length: 12 }, (_, i) => ({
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
  it('renders first page of people and the pager', () => {
    renderList();
    expect(screen.getByRole('heading', { name: 'All People' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').length).toBe(10);
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });

  it('links each person to its detail page', () => {
    renderList();
    const link = screen.getByRole('link', { name: 'nikola-tesla' });
    expect(link).toHaveAttribute('href', 'nikola-tesla/');
  });

  it('filters by name search', async () => {
    const user = userEvent.setup();
    renderList();
    await user.type(screen.getByRole('searchbox'), 'tesla');
    const items = screen.getAllByRole('listitem');
    expect(items.length).toBe(1);
    expect(within(items[0]).getByText('nikola-tesla')).toBeInTheDocument();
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
});
