import { useEffect, useState } from 'react';

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined') {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    const mediaQueryList = window.matchMedia(query);
    const syncMatches = () => {
      setMatches(mediaQueryList.matches);
    };

    syncMatches();
    mediaQueryList.addEventListener('change', syncMatches);
    window.addEventListener('resize', syncMatches);

    return () => {
      mediaQueryList.removeEventListener('change', syncMatches);
      window.removeEventListener('resize', syncMatches);
    };
  }, [query]);

  return matches;
}
