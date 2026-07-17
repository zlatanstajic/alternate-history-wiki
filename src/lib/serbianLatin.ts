// Serbian Cyrillic → Serbian Latin transliteration (Gaj's Latin alphabet).
// The site chrome is sr-Latn, but sr.wikipedia bios arrive in Cyrillic, so bio
// text is transliterated once (at fetch/persist time) into Latin before it is
// committed. The mapping is the standard 1:1 Serbian correspondence; only the
// digraph letters (љ њ џ, and their capitals) expand to two Latin characters.

const SINGLE: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž', з: 'z',
  и: 'i', ј: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', ћ: 'ć', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'č', ш: 'š',
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Ђ: 'Đ', Е: 'E', Ж: 'Ž', З: 'Z',
  И: 'I', Ј: 'J', К: 'K', Л: 'L', М: 'M', Н: 'N', О: 'O', П: 'P', Р: 'R',
  С: 'S', Т: 'T', Ћ: 'Ć', У: 'U', Ф: 'F', Х: 'H', Ц: 'C', Ч: 'Č', Ш: 'Š',
  // Best-effort coverage of non-Serbian (Russian/Ukrainian) Cyrillic letters
  // that can appear in EN-fallback bios' parentheticals, so no raw Cyrillic
  // ever leaks into SR output. Not exact scholarly romanization — just enough
  // to keep foreign names readable in Latin.
  ё: 'e', й: 'j', ъ: '', ь: '', ы: 'y', э: 'e', і: 'i', ґ: 'g', ѓ: 'g', ѕ: 'dz', ќ: 'k',
  Ё: 'E', Й: 'J', Ъ: '', Ь: '', Ы: 'Y', Э: 'E', І: 'I', Ґ: 'G', Ѓ: 'G', Ѕ: 'Dz', Ќ: 'K',
};

// Lowercase digraph expansions (Serbian џ љ њ plus the Russian/Ukrainian
// iotated vowels and є/ї, which also expand to two Latin characters).
const DIGRAPH: Record<string, string> = {
  љ: 'lj', њ: 'nj', џ: 'dž', ю: 'ju', я: 'ja', є: 'je', ї: 'ji',
};
// Uppercase digraph base forms, title-cased ("Lj"); all-caps ("LJ") is chosen
// at runtime when the following character is itself uppercase Cyrillic.
const DIGRAPH_UPPER: Record<string, string> = {
  Љ: 'Lj', Њ: 'Nj', Џ: 'Dž', Ю: 'Ju', Я: 'Ja', Є: 'Je', Ї: 'Ji',
};

// True for an uppercase Cyrillic letter (whole block, not just Serbian А–Я).
const isCyrillicUpper = (ch: string): boolean =>
  ch >= 'Ѐ' && ch <= 'ӿ' && ch === ch.toUpperCase() && ch !== ch.toLowerCase();

/** Transliterate Serbian Cyrillic text to Serbian Latin; non-Cyrillic characters pass through unchanged. */
export function cyrillicToLatin(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch in DIGRAPH) {
      out += DIGRAPH[ch];
    } else if (ch in DIGRAPH_UPPER) {
      // "LJ" when it sits inside an all-caps run, "Lj" otherwise. The run is
      // detected by an uppercase-Cyrillic neighbour on either side, so a trailing
      // digraph (next char undefined/non-Cyrillic) still uppercases when the
      // preceding letter was uppercase Cyrillic (e.g. КОВИЉ → KOVILJ).
      const allCaps =
        isCyrillicUpper(text[i + 1] ?? '') || isCyrillicUpper(text[i - 1] ?? '');
      out += allCaps ? DIGRAPH_UPPER[ch].toUpperCase() : DIGRAPH_UPPER[ch];
    } else if (ch in SINGLE) {
      out += SINGLE[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Collapse a redundant parenthetical that merely repeats the immediately
 * preceding whitespace-delimited token (case-insensitive), e.g. after
 * transliterating an EN-fallback bio whose native-script gloss folded to the
 * same Latin word: "Lunjevica (Lunjevica)" → "Lunjevica", "Mašin (Mašin)," →
 * "Mašin,". Non-redundant parentheticals (content differs) are left untouched.
 */
export function collapseRedundantParenthetical(text: string): string {
  return text.replace(/(\S+)\s+\(([^)]+)\)/g, (match, before: string, inner: string) =>
    before.toLowerCase() === inner.trim().toLowerCase() ? before : match,
  );
}
