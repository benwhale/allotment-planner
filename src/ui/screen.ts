/** How much room there is, for what cannot be left to the styles. index.css asks the same. */
import { useCallback, useSyncExternalStore } from 'react';

/** Together these two are `beside:`, where there is room for a sheet beside the page. */
export const WIDE = '(min-width: 64rem)';
export const ON_ITS_SIDE = '(min-width: 41rem) and (max-height: 30rem)';
/** This is `computer:`, with room for two columns, or for a panel that always stands by the map. */
export const COMPUTER = '(min-width: 80rem)';

export function useScreen(query: string): boolean {
  const follow = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(follow, () => window.matchMedia(query).matches);
}
