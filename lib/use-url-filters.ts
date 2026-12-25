'use client';

import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * Filters of a list the page already holds, kept in the URL query so the
 * choice can be shared. The first render matches the server's (nothing
 * chosen); a shared link's filters apply once the page is interactive.
 * `parse` and `toQuery` must be stable: module functions, not closures.
 */
export function useUrlFilters<T>(empty: T, parse: (query: URLSearchParams) => T, toQuery: (filters: T) => string): [T, Dispatch<SetStateAction<T>>] {
  const [filters, setFilters] = useState<T>(empty);
  // State, not a ref: the URL is written only after the link's filters are in place (React's dev double mount ran the writer first and wiped them).
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFilters(parse(new URLSearchParams(window.location.search)));
    setLoaded(true);
  }, [parse]);

  useEffect(() => {
    if (!loaded) return;
    const { pathname } = window.location;
    const query = toQuery(filters);
    const write = () => {
      // Back to another page fires this too, before the list goes away: that URL is not ours.
      if (window.location.pathname === pathname) window.history.replaceState(window.history.state, '', query ? `?${query}` : pathname);
    };
    write();
    // Closing the panel goes back to the entry from before it opened, whose URL lacks what was chosen inside.
    window.addEventListener('popstate', write);
    return () => window.removeEventListener('popstate', write);
  }, [filters, loaded, toQuery]);

  return [filters, setFilters];
}
