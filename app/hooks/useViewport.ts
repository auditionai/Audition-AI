import { useEffect, useState } from 'react';

/**
 * Reactive viewport breakpoint hook using matchMedia.
 * - Default breakpoint = 1024 (matches Tailwind `lg:` for App Shell & Studios).
 * - Pass 768 for Landing Page (matches Tailwind `md:`).
 */
export function useIsMobileViewport(breakpoint = 1024): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < breakpoint;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = window.matchMedia(`(max-width: ${breakpoint - 1}px)`);
    const sync = () => setIsMobile(query.matches);
    sync();
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', sync);
      return () => query.removeEventListener('change', sync);
    }
    query.addListener(sync);
    return () => query.removeListener(sync);
  }, [breakpoint]);

  return isMobile;
}
