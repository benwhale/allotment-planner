/** A grid of squares to measure by, printed over the ground and the soil and under what grows. */
import { memo } from 'react';
import type { MapTurn } from './types';
import { fromTurned, type PlotSize, turnedBox } from './view';

/** Lines this far apart in centimetres, counted from the left and the top as they are seen. */
export function gridPath(plot: PlotSize, turn: MapTurn, stepCm: number, exceptCm?: number): string {
  const { w, h } = turnedBox(plot, turn);
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    const from = fromTurned({ x: x1, y: y1 }, plot, turn);
    const to = fromTurned({ x: x2, y: y2 }, plot, turn);
    return `M${from.x} ${from.y}L${to.x} ${to.y}`;
  };
  const places = (length: number) =>
    Array.from({ length: Math.ceil(length / stepCm) - 1 }, (_, i) => (i + 1) * stepCm).filter(
      (cm) => !exceptCm || cm % exceptCm !== 0,
    );
  return [
    ...places(w).map((x) => line(x, 0, x, h)),
    ...places(h).map((y) => line(0, y, w, y)),
  ].join('');
}

export const Grid = memo(function Grid({ plot, turn }: { plot: PlotSize; turn: MapTurn }) {
  return (
    <g className="map-grid">
      <path d={gridPath(plot, turn, 100, 500)} />
      <path className="map-grid-strong" d={gridPath(plot, turn, 500)} />
    </g>
  );
});
