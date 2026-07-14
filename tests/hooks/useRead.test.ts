import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRead, getReadStateSync } from '../../src/hooks/useRead';

beforeEach(() => localStorage.clear());

describe('useRead', () => {
  it('starts unread and syncs from storage on mount', () => {
    localStorage.setItem(
      'ahw:data',
      JSON.stringify({ v: 1, lang: 'en', read: { en: ['x'], sr: [] }, list: {} })
    );
    const { result } = renderHook(() => useRead('x', 'en'));
    expect(result.current.isRead).toBe(true);
  });

  it('is false when slug not in storage', () => {
    const { result } = renderHook(() => useRead('nope', 'en'));
    expect(result.current.isRead).toBe(false);
  });

  it('toggle sets and removes read state', () => {
    const { result } = renderHook(() => useRead('y', 'en'));
    act(() => result.current.toggleRead(true));
    expect(result.current.isRead).toBe(true);
    expect(getReadStateSync('y', 'en')).toBe(true);
    act(() => result.current.toggleRead(false));
    expect(result.current.isRead).toBe(false);
    expect(getReadStateSync('y', 'en')).toBe(false);
  });

  it('tracks read state per language', () => {
    const { result } = renderHook(() => useRead('z', 'sr'));
    act(() => result.current.toggleRead(true));
    expect(getReadStateSync('z', 'sr')).toBe(true);
    expect(getReadStateSync('z', 'en')).toBe(false);
  });
});
