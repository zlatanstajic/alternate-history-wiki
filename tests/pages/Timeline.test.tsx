import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LangProvider } from '../../src/i18n/LangContext';
import { Timeline } from '../../src/pages/Timeline';

const data = {
  slug: 'roman',
  title: 'Rome Endures',
  created: '2020-01-01T00:00:00Z',
  modified: '2024-01-01T00:00:00Z',
  tldr: 'Short version.',
  figures: [{ name: 'Caesar', desc: 'the leader' }],
  partOne: { text: 'p1', blocks: ['One. Two.', 'Three.'] },
  partTwo: { text: 'p2', blocks: ['Alt one.'] },
  tags: ['politics', 'war'] as const,
};

beforeEach(() => localStorage.clear());

describe('Timeline page', () => {
  it('renders title, dates, tldr, both parts, and figures', () => {
    render(
      <LangProvider lang="en">
        <Timeline initialData={data} />
      </LangProvider>
    );
    expect(screen.getByRole('heading', { name: 'Rome Endures' })).toBeInTheDocument();
    expect(screen.getByText(/Created:/)).toBeInTheDocument();
    expect(screen.getByText('Short version.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Part One: Recorded History' })).toBeInTheDocument();
    expect(screen.getByText('One. Two.')).toBeInTheDocument();
    expect(screen.getByText('Alt one.')).toBeInTheDocument();
    expect(screen.getByText('Caesar')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Politics' })).toHaveAttribute(
      'href',
      '../../tags/politics/'
    );
  });

  it('toggles read state', async () => {
    const user = userEvent.setup();
    render(
      <LangProvider lang="en">
        <Timeline initialData={data} />
      </LangProvider>
    );
    const btn = screen.getByRole('button', { name: 'Mark as read' });
    expect(btn).toHaveAttribute('aria-pressed', 'false');
    await user.click(btn);
    expect(screen.getByRole('button', { name: 'Mark as unread' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders without tldr/figures and handles bad date', () => {
    render(
      <LangProvider lang="en">
        <Timeline initialData={{ ...data, tldr: null, figures: null, created: 'not-a-date' }} />
      </LangProvider>
    );
    expect(screen.queryByText('Short version.')).not.toBeInTheDocument();
    expect(screen.queryByText('Caesar')).not.toBeInTheDocument();
  });

  it('shows not-found when no timeline data', () => {
    render(
      <LangProvider lang="en">
        <Timeline />
      </LangProvider>
    );
    expect(screen.getByText('Timeline not found')).toBeInTheDocument();
  });
});
