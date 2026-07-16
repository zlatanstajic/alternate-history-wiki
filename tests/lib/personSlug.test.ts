// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { personSlug } from '../../src/lib/personSlug';

describe('personSlug', () => {
  it('merges accented and ASCII spellings to the same slug', () => {
    expect(personSlug('Slobodan Milošević')).toBe(personSlug('Slobodan Milosevic'));
  });

  it('folds đ (which does not decompose under NFD)', () => {
    expect(personSlug('Karađorđe')).toBe('karadjordje');
  });

  it('slugifies a plain name', () => {
    expect(personSlug('Nikola Tesla')).toBe('nikola-tesla');
  });
});
