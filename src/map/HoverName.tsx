import { type RefObject, useEffect, useRef, useState } from 'react';
import type { Vec } from '../domain/geometry';
import type { MapTarget } from './types';

/** Clear of the arrow, and turned to the other side of it near the edges. */
const OFF_PX = 16;
const WIDEST_PX = 288;
const HIGH_PX = 88;

/**
 * Says what a mouse points at, without a press: the name of a bed and what is in it. A finger has no
 * such thing, and a tap tells it.
 */
export function HoverName({
  surface,
  find,
}: {
  surface: RefObject<HTMLElement | null>;
  /** What is at a place on the map, in pixels from its corner, and what to say of it. */
  find: (at: Vec) => { target: MapTarget; words: string } | null;
}) {
  const [seen, setSeen] = useState<{ target: MapTarget; words: string; at: Vec } | null>(null);
  const latest = useRef(find);
  useEffect(() => {
    latest.current = find;
  });
  useEffect(() => {
    const el = surface.current;
    if (!el) return;
    const hide = () => {
      el.style.cursor = '';
      setSeen(null);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons !== 0) return hide();
      const box = el.getBoundingClientRect();
      const at = { x: e.clientX - box.left, y: e.clientY - box.top };
      const found = latest.current(at);
      el.style.cursor = found ? 'pointer' : '';
      // It stays where it came up while the mouse is on the same thing.
      setSeen((was) =>
        found && was?.target.id === found.target.id && was.words === found.words
          ? was
          : found && { ...found, at },
      );
    };
    const hiding = ['pointerdown', 'pointerleave', 'wheel'] as const;
    el.addEventListener('pointermove', onMove);
    for (const type of hiding) el.addEventListener(type, hide, { passive: true });
    return () => {
      el.style.cursor = '';
      el.removeEventListener('pointermove', onMove);
      for (const type of hiding) el.removeEventListener(type, hide);
    };
  }, [surface]);
  if (!seen) return null;
  const { width = 0, height = 0 } = surface.current?.getBoundingClientRect() ?? {};
  const { x, y } = seen.at;
  const isRight = x + OFF_PX + WIDEST_PX > width;
  const isLow = y + OFF_PX + HIGH_PX > height;
  return (
    <p
      aria-hidden
      data-testid="hover-name"
      className="pointer-events-none absolute top-0 left-0 w-max max-w-72 rounded-tag bg-ink px-2.5 py-1 text-small font-semibold text-ground"
      style={{
        transform: `translate(${x + (isRight ? -OFF_PX : OFF_PX)}px, ${y + (isLow ? -OFF_PX : OFF_PX)}px) translate(${isRight ? '-100%' : '0'}, ${isLow ? '-100%' : '0'})`,
      }}
    >
      {seen.words}
    </p>
  );
}
