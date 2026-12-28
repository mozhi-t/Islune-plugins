import { useEffect, useRef, useState } from 'react';

// Render the first screen immediately. Search, sorting and totals always use the full data.
export function useRevealMore(total: number, pageSize = 24, rootMargin = '240px') {
  const [limit, setLimit] = useState(pageSize);
  const more = useRef<HTMLButtonElement>(null);
  const hasMore = total > limit;
  useEffect(() => {
    if (!hasMore || !more.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setLimit(limit + pageSize);
      },
      { rootMargin },
    );
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [hasMore, limit, pageSize, rootMargin]);
  return { limit, more, hasMore, showMore: () => setLimit(limit + pageSize) };
}
