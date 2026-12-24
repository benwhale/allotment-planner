import { useEffect, useRef, useState } from 'react';

/** Long enough to tick a few in a row, and to see that each of them has been taken. */
const HOLD_MS = 2000;

/** Takes back what was saved with a tick. For several at once it gets the id of the one it is for. */
export type TakeBack = (id: string) => Promise<void>;

/** What has been ticked off a moment ago, and still shows. */
export interface Ticks {
  isTicked(id: string): boolean;
  tick(ids: readonly string[], saving: Promise<TakeBack>): void;
  untick(id: string): void;
  /** Shows the day as it is now, without waiting any longer. */
  letGo(): void;
}

interface Held<T> {
  shown: T;
  ticked: ReadonlyMap<string, Promise<TakeBack>>;
}

/**
 * Keeps everything as it is for a moment after something is ticked off, so that nothing moves under
 * a thumb that is about to tick the next one.
 */
export function useHeld<T>(latest: T): [shown: T, ticks: Ticks] {
  const [held, setHeld] = useState<Held<T> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const letGo = () => {
    clearTimeout(timer.current);
    setHeld(null);
  };
  const hold = (change: (ticked: Map<string, Promise<TakeBack>>) => void) => {
    setHeld((was) => {
      const ticked = new Map(was?.ticked);
      change(ticked);
      return { shown: was ? was.shown : latest, ticked };
    });
    clearTimeout(timer.current);
    timer.current = setTimeout(letGo, HOLD_MS);
  };
  /** The shell says what went wrong. Here the ticks go, because they are not true. */
  const giveUp = (error: unknown) => {
    letGo();
    throw error;
  };

  const ticks: Ticks = {
    isTicked: (id) => held?.ticked.has(id) ?? false,
    tick(ids, saving) {
      hold((ticked) => {
        for (const id of ids) ticked.set(id, saving);
      });
      void saving.catch(giveUp);
    },
    untick(id) {
      const saving = held?.ticked.get(id);
      hold((ticked) => ticked.delete(id));
      void saving?.then((takeBack) => takeBack(id)).catch(giveUp);
    },
    letGo,
  };
  return [held ? held.shown : latest, ticks];
}
