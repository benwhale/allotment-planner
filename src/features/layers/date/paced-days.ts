import { useCallback, useEffect, useRef } from 'react';
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';
import { showDay } from './data';

const LONGEST_REST_MS = 32;

/**
 * The days that a finger passes, one at a time: the next is the newest one once the map has drawn the
 * last. A day that came while the map was drawing would have it start all over again, and on a slow
 * phone it would never be done before the finger stops. After a picture the map rests for as long as
 * that took, so that the flag has frames to itself and stays under the finger on any phone.
 */
export function usePacedDays(today: ISODate): {
  showNow: (day: ISODate) => void;
  showSoon: (day: ISODate) => void;
} {
  const waiting = useRef<ISODate | null>(null);
  const frame = useRef(0);
  const askedAt = useRef(0);
  const restUntil = useRef(0);

  const goOn = useCallback(() => {
    if (frame.current) return;
    const look = () => {
      frame.current = 0;
      const { date, drawnDate } = useMapStore.getState();
      const day = waiting.current;
      if (day === null || drawnDate !== (date ?? today)) return;
      if (performance.now() < restUntil.current) {
        frame.current = requestAnimationFrame(look);
        return;
      }
      waiting.current = null;
      askedAt.current = performance.now();
      showDay(day, today);
    };
    frame.current = requestAnimationFrame(look);
  }, [today]);

  useEffect(() => {
    const stop = useMapStore.subscribe((now, before) => {
      if (now.mode !== 'date') waiting.current = null;
      if (waiting.current === null || now.drawnDate === before.drawnDate) return;
      const at = performance.now();
      restUntil.current = at + Math.min(at - askedAt.current, LONGEST_REST_MS);
      goOn();
    });
    return () => {
      stop();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [goOn]);

  const showNow = useCallback(
    (day: ISODate) => {
      waiting.current = null;
      showDay(day, today);
    },
    [today],
  );
  const showSoon = useCallback(
    (day: ISODate) => {
      waiting.current = day;
      goOn();
    },
    [goOn],
  );
  return { showNow, showSoon };
}
