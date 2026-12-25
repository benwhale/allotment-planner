import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/** How far down each page in the history was left, by the key that the router gives it. */
const places = new Map<string, number>();

/** Long enough for a list to be read from the database. */
const WAIT_MS = 2000;

/**
 * Goes down the page and holds that place while the page is being read, because what grows above it
 * would push it away. Stops when the user starts to scroll.
 */
function scrollBackTo(y: number): () => void {
  const goThere = () => {
    window.scrollTo(0, y); // newer browsers return a promise here, which must not reach React
  };
  goThere();
  if (y === 0) return () => {};

  const page = new ResizeObserver(goThere);
  const timer = setTimeout(stop, WAIT_MS);
  const takeOver = ['wheel', 'pointerdown', 'keydown'] as const;
  function stop() {
    page.disconnect();
    clearTimeout(timer);
    for (const type of takeOver) window.removeEventListener(type, stop);
  }
  for (const type of takeOver) window.addEventListener(type, stop, { passive: true });
  page.observe(document.documentElement);
  return stop;
}

/** A new page starts at the top. Going back returns to where that page was left. */
export function useScrollPlace(page: string): void {
  const { key } = useLocation();
  const isBack = useNavigationType() === 'POP';

  // Before the page is painted, or it would show for a moment as far down as the last one was.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another page is shown
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual';
    return scrollBackTo((isBack && places.get(key)) || 0);
  }, [page]);

  useEffect(() => {
    // A page that keeps a choice in its address has a new key for each choice, without moving.
    if (!places.has(key)) places.set(key, window.scrollY);
    const note = () => {
      // The address changes a moment before the page does. What moves in between is neither's.
      const current: unknown = window.history.state?.key ?? 'default';
      if (current === key) places.set(key, window.scrollY);
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, [key]);
}
