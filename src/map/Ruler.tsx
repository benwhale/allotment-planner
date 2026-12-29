/**
 * Two rulers to read distances from, along the top and the left of the plot. From afar the scale bar
 * is enough, so they come with the finer lines of the grid. Where the edge of the plot is off the
 * screen they stay at the edge of the map.
 */
import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { Camera, Viewport } from '../domain/geometry';
import { formatLength, type LengthUnit } from '../ui/format';
import { NAME_PX } from './labels';
import type { MapStore } from './store';
import type { MapTurn } from './types';
import { type PlotSize, turnedBox } from './view';

/** The zoom at which the grid has lines between the metres. */
const FROM_ZOOM = 0.5;
export const RULER_PX = 20;
/** Marks closer together than this can't be counted. */
const MIN_MARK_PX = 8;
/** Room for the longest words, and a gap: '12.5 m', '1,000 cm' or '10 ft 6 in'. */
const wordsPx = (unit: LengthUnit) => (unit === 'm' ? 50 : 68);

const FOOT_CM = 30.48;
const scales = {
  metric: { marks: [5, 10, 50, 100], words: [10, 20, 50, 100, 200] },
  feet: {
    marks: [1 / 12, 0.5, 1].map((ft) => ft * FOOT_CM),
    words: [0.5, 1, 2, 5].map((ft) => ft * FOOT_CM),
  },
};

interface Mark {
  /** On the screen, along the ruler. */
  px: number;
  /** Null on a mark without words. */
  words: string | null;
}

/** The marks between two places on the screen, for a side of the plot that starts at `zeroPx`. */
export function rulerMarks(
  { zeroPx, fromPx, toPx }: { zeroPx: number; fromPx: number; toPx: number },
  zoom: number,
  unit: LengthUnit,
): Mark[] {
  const { marks, words } = scales[unit === 'ft' ? 'feet' : 'metric'];
  const roomPx = wordsPx(unit);
  const closest = (steps: readonly number[], px: number) =>
    steps.find((cm) => cm * zoom >= px) ?? (steps.at(-1) as number);
  const [stepCm, wordsCm] = [closest(marks, MIN_MARK_PX), closest(words, roomPx)];
  const every = Math.max(1, Math.round(wordsCm / stepCm));
  const first = Math.max(1, Math.ceil((fromPx - zeroPx) / zoom / stepCm));
  const last = Math.floor((toPx - zeroPx) / zoom / stepCm);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
    const n = first + i;
    const px = zeroPx + n * stepCm * zoom;
    // Words that would be cut off, or stand in the corner of both rulers, are left out.
    const hasRoom = px - fromPx >= roomPx / 2 && toPx - px >= roomPx / 2;
    return { px, words: n % every === 0 && hasRoom ? formatLength(n * stepCm, unit) : null };
  });
}

interface Seen {
  plot: PlotSize;
  turn: MapTurn;
  viewport: Viewport;
}

/** Both rulers as SVG, or nothing from afar. */
export function drawRulers(camera: Camera, seen: Seen, unit: LengthUnit): string {
  const { zoom } = camera;
  const { plot, turn, viewport } = seen;
  if (zoom < FROM_ZOOM) return '';
  const { w, h } = turnedBox(plot, turn);
  const [left, top] = [-camera.x * zoom, -camera.y * zoom];
  const right = Math.min(viewport.width, left + w * zoom);
  const bottom = Math.min(viewport.height, top + h * zoom);
  // Just outside the plot where there is room for that.
  const [x, y] = [Math.max(0, left - RULER_PX), Math.max(0, top - RULER_PX)];
  const [innerX, innerY] = [x + RULER_PX, y + RULER_PX];
  if (right <= innerX || bottom <= innerY) return '';

  const across = rulerMarks({ zeroPx: left, fromPx: innerX, toPx: right }, zoom, unit);
  const down = rulerMarks({ zeroPx: top, fromPx: innerY, toPx: bottom }, zoom, unit);
  const long = (mark: Mark) => (mark.words ? 6 : 3);
  const at = (n: number) => n.toFixed(1);
  const ticks = [
    ...across.map((mark) => `M${at(mark.px)} ${at(innerY)}v${-long(mark)}`),
    ...down.map((mark) => `M${at(innerX)} ${at(mark.px)}h${-long(mark)}`),
  ].join('');
  const text = (words: string, place: string) =>
    `<text class="map-name" font-size="${NAME_PX}" text-anchor="middle" transform="${place}">${words}</text>`;
  return [
    `<path class="map-ruler-plate" d="M${at(x)} ${at(y)}H${at(right)}V${at(innerY)}H${at(innerX)}V${at(bottom)}H${at(x)}Z"/>`,
    `<path class="map-ruler-ticks" d="${ticks}"/>`,
    ...across.map(({ px, words }) =>
      words ? text(words, `translate(${at(px)} ${at(innerY - 8)})`) : '',
    ),
    ...down.map(({ px, words }) =>
      words ? text(words, `translate(${at(innerX - 8)} ${at(px)}) rotate(-90)`) : '',
    ),
  ].join('');
}

/** Draws at a camera that may be ahead of the store's. */
export type DrawAt = (camera: Camera) => void;

/**
 * Follows the map under a finger without React, as the picture does: `drawAt` is called for every
 * frame in which the map moves.
 */
export function Ruler({
  store,
  unit,
  drawAt,
}: {
  store: MapStore;
  unit: LengthUnit;
  drawAt: RefObject<DrawAt | null>;
}) {
  const group = useRef<SVGGElement>(null);
  const last = useRef<Camera>(null);
  useLayoutEffect(() => {
    let drawn = '';
    const draw: DrawAt = (camera) => {
      last.current = camera;
      const next = drawRulers(camera, store.getState(), unit);
      if (next === drawn || !group.current) return;
      drawn = next;
      group.current.innerHTML = next;
    };
    drawAt.current = draw;
    draw(last.current ?? store.getState().camera);
    return () => {
      drawAt.current = null;
    };
  }, [store, unit, drawAt]);
  return (
    <svg aria-hidden="true" className="map-ruler" data-testid="map-ruler">
      <g ref={group} />
    </svg>
  );
}
