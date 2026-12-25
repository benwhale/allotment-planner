import { useEffect } from 'react';
import { HELD_TAP } from '../map';

/** Two taps this close together, in time and on the screen, are one, made twice by a wet thumb. */
const DOUBLE_TAP_MS = 400;
const SAME_PLACE_PX = 30;

/** What a press belongs to. The map counts taps itself, so it is one with everything on it. */
function controlOf(target: EventTarget | null): Element | null {
  if (!(target instanceof Element)) return null;
  return (
    target.closest('[data-own-taps], label') ??
    target.closest('a, button, input, select, summary, textarea, [tabindex]')
  );
}

interface Press {
  control: Element | null;
  x: number;
  y: number;
}

/**
 * What a press is made of. A finger's is stopped whole, so that nobody waits for a finger to come up
 * that they heard going down.
 */
const parts = ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'] as const;

/**
 * Keeps the second of two quick taps from whatever has come under the finger since the first. A tap
 * can close a sheet, or put other buttons in the place of the one that was pressed: "Cancel" pressed
 * twice must not press the "Undo" that is there afterwards. A second tap on the same button is for
 * that button to judge, and one beside a button that is still there is meant for its neighbour.
 *
 * The map hears of a tap that was kept from what the first one has brought over it, because two quick
 * taps there bring something close.
 */
export function useSingleTaps(): void {
  useEffect(() => {
    let press: Press | null = null;
    /** The last press that became a click. */
    let last: (Press & { at: number }) | null = null;
    let isMouse = false;
    let isStray = false;

    /** Something else has taken the place of what was pressed last, and is pressed now. */
    const hasReplaced = (control: Element | null): boolean =>
      last !== null &&
      control !== last.control &&
      controlOf(document.elementFromPoint(last.x, last.y)) !== last.control;

    const onPart = (e: MouseEvent) => {
      const { type, clientX: x, clientY: y, timeStamp } = e;
      if (type === 'pointerdown') {
        press = { control: controlOf(e.target), x, y };
        isMouse = (e as PointerEvent).pointerType === 'mouse';
        const isSecond =
          !isMouse &&
          last !== null &&
          timeStamp - last.at <= DOUBLE_TAP_MS &&
          Math.hypot(x - last.x, y - last.y) <= SAME_PLACE_PX;
        isStray = isSecond && hasReplaced(press.control);
      }
      // Keys and scripts click as well, without a press.
      if (type === 'click' && e.detail === 0) return;
      // A mouse counts its clicks itself, and tells it when the rest of the press has been heard.
      if (type === 'click' && isMouse) isStray = e.detail > 1 && hasReplaced(controlOf(e.target));
      if (isStray) {
        e.stopPropagation();
        e.preventDefault();
        if (type === 'click') {
          const place = { clientX: x, clientY: y };
          last?.control?.closest('[data-own-taps]')?.dispatchEvent(new MouseEvent(HELD_TAP, place));
        }
      } else if (type === 'click' && press) {
        last = { ...press, at: timeStamp };
      }
    };

    for (const part of parts) window.addEventListener(part, onPart, { capture: true });
    return () => {
      for (const part of parts) window.removeEventListener(part, onPart, { capture: true });
    };
  }, []);
}
