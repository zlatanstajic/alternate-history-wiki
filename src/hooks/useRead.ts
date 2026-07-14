import { useEffect, useState } from 'react';
import * as storage from '../lib/storage';
import type { Lang } from '../i18n/strings';

/**
 * Helper: get per-lang read state synchronously (no hook).
 * Used for filtering when hooks can't be called.
 * Returns false during SSR (storage guards localStorage).
 */
export function getReadStateSync(slug: string, lang: Lang): boolean {
  return storage.isRead(slug, lang);
}

/**
 * Hook: per-language read state for timeline slugs, backed by the `ah:data` blob.
 * Blob is read only on mount (effect) to preserve SSR/hydration parity.
 */
export function useRead(slug: string, lang: Lang) {
  const [isRead, setIsRead] = useState(false);

  // Sync from storage on mount / lang change.
  useEffect(() => {
    setIsRead(storage.isRead(slug, lang));
  }, [slug, lang]);

  const toggleRead = (newState: boolean) => {
    setIsRead(newState);
    storage.setRead(slug, lang, newState);
  };

  return { isRead, toggleRead };
}
