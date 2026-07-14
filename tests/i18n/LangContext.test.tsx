import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { LangProvider, useLang } from '../../src/i18n/LangContext';
import * as storage from '../../src/lib/storage';

function Probe() {
  const { lang, t, intlLocale, setLang } = useLang();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="home">{t('navHome')}</span>
      <span data-testid="intl">{intlLocale}</span>
      <button onClick={() => setLang('sr')}>set-sr</button>
    </div>
  );
}

beforeEach(() => localStorage.clear());

describe('LangContext', () => {
  it('t() returns English dict under forced en', () => {
    render(
      <LangProvider lang="en">
        <Probe />
      </LangProvider>
    );
    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(screen.getByTestId('home')).toHaveTextContent('Home');
    expect(screen.getByTestId('intl')).toHaveTextContent('en');
  });

  it('t() returns Serbian dict under forced sr', () => {
    render(
      <LangProvider lang="sr">
        <Probe />
      </LangProvider>
    );
    expect(screen.getByTestId('home')).toHaveTextContent('Početna');
    expect(screen.getByTestId('intl')).toHaveTextContent('sr-Latn');
  });

  it('derives lang from /sr/ pathname when not forced', () => {
    window.history.pushState({}, '', '/sr/timelines/');
    render(
      <LangProvider>
        <Probe />
      </LangProvider>
    );
    expect(screen.getByTestId('lang')).toHaveTextContent('sr');
    window.history.pushState({}, '', '/');
  });

  it('setLang writes through to storage', () => {
    render(
      <LangProvider lang="en">
        <Probe />
      </LangProvider>
    );
    act(() => screen.getByText('set-sr').click());
    expect(storage.getLang()).toBe('sr');
  });
});
