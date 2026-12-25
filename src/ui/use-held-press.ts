import { type MouseEvent, useCallback, useEffect, useLayoutEffect, useRef } from 'react';

const HOLD_MS = 400;
const REPEAT_MS = 200;

/**
 * For a button that takes one step: held down it goes on, five times a second, until it is let go or
 * there is no further step. A key that is held repeats by itself.
 */
export function useHeldPress(step: (() => void) | undefined) {
  const latest = useRef(step);
  useLayoutEffect(() => {
    latest.current = step;
  });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hasRepeated = useRef(false);
  const stop = useCallback(() => clearTimeout(timer.current), []);
  useEffect(() => stop, [stop]);

  const goOn = () => {
    if (!latest.current) return;
    hasRepeated.current = true;
    latest.current();
    timer.current = setTimeout(goOn, REPEAT_MS);
  };
  return {
    onPointerDown: () => {
      stop();
      hasRepeated.current = false;
      timer.current = setTimeout(goOn, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    // A finger that rests on a button brings up a menu on some phones.
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClick: ({ detail }: MouseEvent) => {
      // The click that ends a long press is not one more step.
      if (hasRepeated.current && detail !== 0) return;
      latest.current?.();
    },
  };
}
