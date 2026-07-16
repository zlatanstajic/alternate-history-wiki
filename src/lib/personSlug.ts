// Serbian latin letters that don't decompose under NFD (đ/Đ have no combining
// form), so map them explicitly before the NFD strip or they'd be deleted.
const FOLD_MAP: Record<string, string> = {
  đ: 'dj', ž: 'z', š: 's', č: 'c', ć: 'c',
  Đ: 'DJ', Ž: 'Z', Š: 'S', Č: 'C', Ć: 'C',
};

/** Fold a person name to an ASCII slug that is also its display name and merge key. */
export function personSlug(name: string): string {
  return name
    .replace(/[đžščćĐŽŠČĆ]/g, (ch) => FOLD_MAP[ch])
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
