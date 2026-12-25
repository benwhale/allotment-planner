/** Whether the last thing that somebody did was to press a key. */
let isByKey = false;
const listen = (event: 'keydown' | 'pointerdown', isKey: boolean) =>
  window.addEventListener(
    event,
    () => {
      isByKey = isKey;
    },
    { capture: true },
  );
listen('keydown', true);
listen('pointerdown', false);

/**
 * Puts the focus on what took the place of a control that was just used. The ring is for somebody
 * who uses keys. A browser cannot always tell, and may draw one after a tap.
 */
export const takeFocus = (el: HTMLElement | null | undefined): void =>
  el?.focus({ preventScroll: true, focusVisible: isByKey });
