import { useEffect, useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * How far down each page in the history was left, by the key that the router gives it. One that was
 * opened with an address from outside the app has no key, and goes by its own name.
 */
const places = new Map<string, number>();
const NO_KEY = 'default';

/** What counts as one page. A sheet over the plot has an address of its own, but it is not another. */
export const pageOf = (pathname: string): string => {
  const section = pathname.split('/')[1] ?? '';
  return section === 'plot' ? section : pathname;
};

/** Long enough for a list to be read from the database. */
const WAIT_MS = 2000;

/** What tells that somebody scrolls the page themselves. */
const takeOver = ['wheel', 'pointerdown', 'keydown'] as const;

/**
 * Goes to a place on the page and holds it while the page is being read, because what grows above it
 * would push it away. Stops when the user starts to scroll.
 */
function hold(goThere: () => void): () => void {
  goThere();
  const page = new ResizeObserver(goThere);
  const timer = setTimeout(stop, WAIT_MS);
  function stop() {
    page.disconnect();
    clearTimeout(timer);
    for (const type of takeOver) window.removeEventListener(type, stop);
  }
  for (const type of takeOver) window.addEventListener(type, stop, { passive: true });
  page.observe(document.documentElement);
  return stop;
}

// Newer browsers return a promise for each of these, which must not reach React.
const scrollTo = (y: number) => {
  window.scrollTo(0, y);
};
const showPart = (id: string) => {
  const part = document.getElementById(id);
  if (part) part.scrollIntoView();
  else window.scrollTo(0, 0);
};

/**
 * A new page starts at the top, or at the part of it that the address names, as `/settings#backup`
 * does. Going back returns to where that page was left.
 */
export function useScrollPlace(page: string): void {
  const { key, hash } = useLocation();
  const isBack = useNavigationType() === 'POP';
  const part = hash.slice(1);
  const entry = key === NO_KEY ? `${NO_KEY} ${page}` : key;

  // Before the page is painted, or it would show for a moment as far down as the last one was.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when another page or a part is shown
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual';
    const left = isBack ? places.get(entry) : undefined;
    if (part && (left === undefined || key === NO_KEY)) return hold(() => showPart(part));
    if (left) return hold(() => scrollTo(left));
    scrollTo(0);
  }, [page, part, part && key]);

  useEffect(() => {
    // A page that keeps a choice in its address has a new key for each choice, without moving.
    if (!places.has(entry)) places.set(entry, window.scrollY);
    const note = () => {
      // The address changes a moment before the page does. What moves in between is neither's.
      const current: unknown = window.history.state?.key ?? NO_KEY;
      if (current === key) places.set(entry, window.scrollY);
    };
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, [key, entry]);
}

// ── A phone that is turned ───────────────────────────────────────────────────

/** iOS turns a page in steps, and the one that shifts it can come late. */
const AFTER_TURN_MS = [0, 60, 300, 800] as const;
/** By then iOS has mostly put the page back itself. */
const AFTER_KEYBOARD_MS = [400, 900] as const;
/** Lower than any keyboard, and higher than the bars of a browser. */
const KEYBOARD_PX = 150;

/** How far down the page can be. A screen that fills the phone has nowhere to go. */
function lastPlace(): number {
  if (document.querySelector('[data-fill]')) return 0;
  const { scrollHeight, clientHeight } = document.documentElement;
  return Math.max(0, scrollHeight - clientHeight);
}

/**
 * Puts the page back when the phone has been turned, and when the keyboard has gone.
 *
 * iOS leaves an app on the Home Screen scrolled by the height of the status bar when it is turned
 * upright, even where there is nothing to scroll (webkit.org/b/322083). What is fixed to the screen
 * is still drawn in its place, but a press on it goes to whatever is that much further down, so that
 * no button of a bar or a sheet answers until the phone is turned again.
 */
export function useSteadyPage(): void {
  useEffect(() => {
    const { visualViewport } = window;
    let width = window.innerWidth;
    let looks: ReturnType<typeof setTimeout>[] = [];
    let isTurning = false;
    /** A page that was at its top stays there. Any other keeps the place that the browser gives it. */
    let isAtTop = false;

    const putBack = () => {
      const { scale, height, offsetTop } = visualViewport ?? noViewport();
      // It is moved on purpose to show a field above the keyboard, or what somebody pinched larger.
      if (scale > 1.01 || window.innerHeight - height > KEYBOARD_PX) return;
      const y = isAtTop ? 0 : Math.min(Math.max(0, window.scrollY), lastPlace());
      const isOff = window.scrollX !== 0 || window.scrollY !== y || (y === 0 && offsetTop > 1);
      if (isOff) window.scrollTo(0, y);
    };

    const onResize = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth;
        // At this step the page is still where it was left.
        isAtTop ||= window.scrollY <= 0;
        isTurning = true;
      }
      looks.forEach(clearTimeout);
      looks = (isTurning ? AFTER_TURN_MS : AFTER_KEYBOARD_MS).map((ms) => setTimeout(putBack, ms));
      looks.push(setTimeout(rest, 1000));
    };
    const rest = () => {
      isTurning = false;
      isAtTop = false;
    };
    /** Whoever scrolls meanwhile goes where they like. */
    const letGo = () => {
      isAtTop = false;
    };

    window.addEventListener('resize', onResize);
    visualViewport?.addEventListener('resize', onResize);
    for (const type of takeOver) window.addEventListener(type, letGo, { passive: true });
    return () => {
      looks.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      visualViewport?.removeEventListener('resize', onResize);
      for (const type of takeOver) window.removeEventListener(type, letGo);
    };
  }, []);
}

/** For a browser that does not tell what is in view. */
const noViewport = () => ({ scale: 1, height: window.innerHeight, offsetTop: 0 });
