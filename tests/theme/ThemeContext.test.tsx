import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ThemeProvider, useTheme } from '../../src/theme/ThemeContext';
import * as storage from '../../src/lib/storage';

function Probe() {
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setTheme('light')}>set-light</button>
      <button onClick={() => setTheme('dark')}>set-dark</button>
      <button onClick={() => setTheme('auto')}>set-auto</button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('ThemeContext', () => {
  it('defaults to auto with no attribute set', () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    expect(screen.getByTestId('theme')).toHaveTextContent('auto');
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
  });

  it('light/dark set the attribute and persist; auto removes it', () => {
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    act(() => screen.getByText('set-dark').click());
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(storage.getTheme()).toBe('dark');

    act(() => screen.getByText('set-light').click());
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(storage.getTheme()).toBe('light');

    act(() => screen.getByText('set-auto').click());
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(storage.getTheme()).toBe('auto');
  });

  it('reads the saved theme back on mount', () => {
    storage.setTheme('dark');
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>
    );
    expect(screen.getByTestId('theme')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
