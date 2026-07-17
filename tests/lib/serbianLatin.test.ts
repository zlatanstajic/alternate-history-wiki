// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { cyrillicToLatin, collapseRedundantParenthetical } from '../../src/lib/serbianLatin';

describe('cyrillicToLatin', () => {
  it('transliterates a full Cyrillic bio to Serbian Latin', () => {
    expect(
      cyrillicToLatin('Никола Тесла био је српски и амерички проналазач.'),
    ).toBe('Nikola Tesla bio je srpski i američki pronalazač.');
  });

  it('maps the accented single letters (ђ ж ћ č ш ц)', () => {
    expect(cyrillicToLatin('ђ ж з ћ ч џ ш ц')).toBe('đ ž z ć č dž š c');
  });

  it('expands lowercase digraphs љ њ џ', () => {
    expect(cyrillicToLatin('љубав њива џеп')).toBe('ljubav njiva džep');
  });

  it('title-cases a capital digraph before lowercase (Његош → Njegoš)', () => {
    expect(cyrillicToLatin('Његош')).toBe('Njegoš');
  });

  it('uppercases a capital digraph inside an all-caps run (ЊЕГОШ → NJEGOŠ)', () => {
    expect(cyrillicToLatin('ЊЕГОШ')).toBe('NJEGOŠ');
  });

  it('passes non-Cyrillic text through unchanged, converting only embedded Cyrillic', () => {
    expect(cyrillicToLatin('Queen (Луњевица) 1900')).toBe('Queen (Lunjevica) 1900');
    expect(cyrillicToLatin('')).toBe('');
  });

  it('best-effort transliterates non-Serbian (Russian) Cyrillic so nothing leaks', () => {
    // Igor Ivanov (Russian: Игорь Иванов) — ь drops, й→j, iotated vowels expand.
    expect(cyrillicToLatin('Игорь Иванов')).toBe('Igor Ivanov');
    expect(cyrillicToLatin('юрий ярослав ёж')).toBe('jurij jaroslav ež');
  });

  it('all-caps detection works for extended uppercase Cyrillic', () => {
    expect(cyrillicToLatin('ЯРОСЛАВ')).toBe('JAROSLAV');
  });

  it('uppercases a trailing digraph at the end of an all-caps word (КОВИЉ → KOVILJ)', () => {
    expect(cyrillicToLatin('КОВИЉ')).toBe('KOVILJ');
  });
});

describe('collapseRedundantParenthetical', () => {
  it('collapses a parenthetical repeating the preceding token', () => {
    expect(collapseRedundantParenthetical('née Lunjevica (Lunjevica) and formerly Mašin (Mašin),')).toBe(
      'née Lunjevica and formerly Mašin,',
    );
  });

  it('is case-insensitive', () => {
    expect(collapseRedundantParenthetical('Mašin (mašin)')).toBe('Mašin');
  });

  it('leaves non-redundant parentheticals untouched', () => {
    expect(collapseRedundantParenthetical('Nikola Tesla (inventor)')).toBe('Nikola Tesla (inventor)');
    expect(collapseRedundantParenthetical('plain text')).toBe('plain text');
  });
});
