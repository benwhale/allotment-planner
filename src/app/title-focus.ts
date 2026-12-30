import { useEffect, useRef } from 'react';

/** Long enough for a sheet to close, and for a page to be read from the database. */
const WAIT_MS = 1500;

/** What has the focus until it closes: a sheet or a dialog, which the page may be opened from. */
const isInDialog = (el: Element) => el.closest('[role=dialog]') !== null;

/** Goes to the title once nothing has the focus. Whatever takes it meanwhile keeps it. */
function goToTitle(): () => void {
  const until = performance.now() + WAIT_MS;
  let frame = 0;
  const look = () => {
    const { activeElement, body } = document;
    if (activeElement && activeElement !== body && !isInDialog(activeElement)) return;
    // The plot stays there beside a page in its column, so that page comes first.
    const title =
      document.querySelector<HTMLElement>('[data-panel-page] h1[tabindex]') ??
      document.querySelector<HTMLElement>('main h1[tabindex]');
    if (title && activeElement === body) title.focus({ preventScroll: true });
    else if (performance.now() < until) frame = requestAnimationFrame(look);
  };
  look();
  return () => cancelAnimationFrame(frame);
}

/**
 * Starts a screen reader, and the Tab key, at the title of a page that has just come. The button that
 * led to it went with the page before, and nothing would tell that there is another. A tab, a field
 * or a mode that has the focus keeps it, and an app that was just opened starts at its beginning.
 */
export function useTitleFocus(page: string): void {
  const before = useRef<string>(undefined);
  useEffect(() => {
    const from = before.current;
    before.current = page;
    // The first address only leads on to the tab that the app opens on.
    if (from === undefined || from === '/' || from === page) return;
    return goToTitle();
  }, [page]);
}
