import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Infinite-scroll windowing over a client-side list.
 */
export function useInfiniteScroll(total: number, resetKey: unknown, batch = 24) {
  const [count, setCount] = useState(batch);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const visibleCount = Math.min(count, total);
  const hasMore = count < total;

  const loadMore = useCallback(() => {
    setCount((c) => Math.min(c + batch, total));
  }, [batch, total]);

  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setCount(batch);
  }, [resetKey, batch]);

  useEffect(() => {
    if (!hasMore) return;
    if (typeof IntersectionObserver === 'undefined') return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore, visibleCount]);

  return { visibleCount, hasMore, sentinelRef, loadMore };
}
