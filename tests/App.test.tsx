import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import App from '../src/App';

// App reads content from window globals; leave them empty so pages render their
// empty/not-found states. We only assert the router picks the right page.
beforeEach(() => localStorage.clear());

function at(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('App router', () => {
  it('renders Home at root', () => {
    at('/');
    expect(screen.getByRole('heading', { name: 'Alternate History Wiki' })).toBeInTheDocument();
  });

  it('renders Timelines listing', () => {
    at('/timelines/');
    expect(screen.getByRole('heading', { name: 'All Timelines' })).toBeInTheDocument();
  });

  it('renders a Timeline article route', () => {
    at('/timelines/some-slug/');
    // No window.__TIMELINE__ set => not-found branch of Timeline.
    expect(screen.getByText('Timeline not found')).toBeInTheDocument();
  });

  it('renders People listing', () => {
    at('/people/');
    expect(screen.getByRole('heading', { name: 'All People' })).toBeInTheDocument();
  });

  it('renders a Person detail route', () => {
    at('/people/some-person/');
    // No window.__PERSON__ set => not-found branch of Person.
    expect(screen.getByText('Person not found')).toBeInTheDocument();
  });

  // These assert route PARSING of localized SR segments. App has no LangProvider
  // in the test tree, so chrome renders with the default (English) dictionary;
  // the heading proving the right page was picked is the English one.
  it('renders timelines listing at /sr/hronologije/', () => {
    at('/sr/hronologije/');
    expect(screen.getByRole('heading', { name: 'All Timelines' })).toBeInTheDocument();
  });

  it('renders a timeline article at /sr/hronologije/<slug>/', () => {
    at('/sr/hronologije/foo/');
    expect(screen.getByText('Timeline not found')).toBeInTheDocument();
  });

  it('renders people listing at /sr/osobe/', () => {
    at('/sr/osobe/');
    expect(screen.getByRole('heading', { name: 'All People' })).toBeInTheDocument();
  });

  it('renders a person detail at /sr/osobe/<slug>/', () => {
    at('/sr/osobe/bar/');
    expect(screen.getByText('Person not found')).toBeInTheDocument();
  });
});
