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

const bio = {
  bio: 'Serbian-American inventor and electrical engineer.',
  wikipediaUrl: 'https://en.wikipedia.org/wiki/Nikola_Tesla',
  imageUrl: 'https://upload.wikimedia.org/tesla.jpg',
  imageAlt: 'Tesla portrait',
  bioLicense: 'CC BY-SA 4.0',
  bioLicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  bioModified: false,
  imageAttribution: {
    author: 'Example photographer', credit: 'Original portrait', license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tesla.jpg',
  },
};

function renderPerson(
  initialData?: typeof data & { bio?: Omit<typeof bio, 'imageUrl' | 'imageAlt' | 'imageAttribution'> & {
    imageUrl: string | null; imageAlt: string | null; imageAttribution: typeof bio.imageAttribution | null;
  } },
  lang: 'en' | 'sr' = 'en'
) {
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

  it('renders bio text, image, and Wikipedia attribution when a bio exists', () => {
    renderPerson({ ...data, bio });
    expect(
      screen.getByText('Serbian-American inventor and electrical engineer.')
    ).toBeInTheDocument();
    const img = screen.getByRole('img', { name: 'Tesla portrait' });
    expect(img).toHaveAttribute('src', 'https://upload.wikimedia.org/tesla.jpg');
    const source = screen.getByRole('link', { name: 'Source: Wikipedia' });
    expect(source).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Nikola_Tesla');
    expect(source).toHaveAttribute('target', '_blank');
    expect(source).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', bio.bioLicenseUrl);
    expect(screen.getByRole('link', { name: 'Portrait source' })).toHaveAttribute('href', bio.imageAttribution.sourceUrl);
    expect(screen.getByRole('link', { name: 'CC BY-SA 3.0' })).toHaveAttribute('href', bio.imageAttribution.licenseUrl);
    expect(screen.getByText(/Example photographer/)).toBeInTheDocument();
    expect(screen.queryByText(/Transliterated/)).not.toBeInTheDocument();
  });

  it('withholds an uncredited portrait while retaining the biography', () => {
    renderPerson({ ...data, bio: { ...bio, imageAttribution: null } });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(bio.bio)).toBeInTheDocument();
  });

  it('renders modification notices in both locales', () => {
    const view = renderPerson({ ...data, bio: { ...bio, bioModified: true } });
    expect(screen.getByText(/Transliterated to Serbian Latin/)).toBeInTheDocument();
    view.unmount();
    renderPerson({ ...data, bio: { ...bio, bioModified: true } }, 'sr');
    expect(screen.getByText(/Preslovljeno na srpsku latinicu/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Izvor portreta' })).toBeInTheDocument();
  });

  it('omits the image when imageUrl is null and falls back alt to the name', () => {
    renderPerson({ ...data, bio: { ...bio, imageUrl: null, imageAlt: null } });
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(
      screen.getByText('Serbian-American inventor and electrical engineer.')
    ).toBeInTheDocument();
  });

  it('always renders the localized banner above the timeline list', () => {
    renderPerson(data); // no bio at all
    expect(
      screen.getByRole('heading', { name: 'This person is mentioned in the following timelines' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument();
  });

  it('banner is Serbian on SR pages', () => {
    renderPerson({ ...data, bio }, 'sr');
    expect(
      screen.getByRole('heading', { name: 'Ova osoba se pominje u sledećim hronologijama' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Izvor: Vikipedija' })).toBeInTheDocument();
  });
});
