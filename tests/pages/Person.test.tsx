import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { LangProvider } from '../../src/i18n/LangContext';
import { Person } from '../../src/pages/Person';
import * as storage from '../../src/lib/storage';

const data = {
  slug: 'nikola-tesla',
  name: 'nikola-tesla',
  timelines: [
    { slug: 'a', title: 'Alpha', desc: 'inventor' },
    { slug: 'b', title: 'Beta', desc: '' },
  ],
};

function renderPerson(initialData?: typeof data, lang: 'en' | 'sr' = 'en') {
  return render(
    <LangProvider lang={lang}>
      <Person initialData={initialData} />
    </LangProvider>
  );
}

describe('Person page', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders the name and one link per timeline', () => {
    renderPerson(data);
    expect(screen.getByRole('heading', { name: 'nikola-tesla' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '../../timelines/a/'
    );
    expect(screen.getByRole('link', { name: 'Beta' })).toHaveAttribute(
      'href',
      '../../timelines/b/'
    );
  });

  it('Serbian person links climb to the localized timelines dir', () => {
    renderPerson(data, 'sr');
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute(
      'href',
      '../../hronologije/a/'
    );
  });

  it('does not render the per-figure desc', () => {
    renderPerson(data);
    expect(screen.queryByText(/inventor/)).not.toBeInTheDocument();
  });

  it('marks a timeline as read when it is in the read blob', async () => {
    storage.setRead('a', 'en', true);
    renderPerson(data);
    // Read state hydrates in an effect; badge shows via the `read` class on the <li>.
    await waitFor(() => {
      const readLink = screen.getByRole('link', { name: 'Alpha' });
      expect(readLink.closest('li')).toHaveClass('read');
    });
    expect(screen.getByRole('link', { name: 'Beta' }).closest('li')).not.toHaveClass('read');
  });

  it('renders not-found when no data', () => {
    renderPerson(undefined);
    expect(screen.getByText('Person not found')).toBeInTheDocument();
  });
});
