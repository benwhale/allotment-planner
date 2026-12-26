/** Squares to measure by, printed over the ground and the soil and under whatever grows there. */
import { memo } from 'react';
import type { GridStep, MapTurn } from './types';
import { fromTurned, type PlotSize, turnedBox } from './view';

const METRE_CM = 100;
/** Every fifth metre has a stronger line, to count by. */
const STRONG_CM = METRE_CM * 5;
/** Metres closer together than this on the screen are a tint, not a grid. */
const MIN_GAP_PX = 12;
/** The same for the closer lines that somebody has asked for. */
const MIN_FINE_GAP_PX = 8;
/** Steps in between. While the plot is edited they come unasked, from this many pixels to the cm. */
const fine = [
  { stepCm: 50, fromZoom: 0.5 },
  { stepCm: 10, fromZoom: 1.2 },
];

/**
 * Lines this far apart, without those that a wider step has already. They are counted from the left
 * and the top as they are seen, as the numbers and the snapping of the bed editor are.
 */
export function gridPath(plot: PlotSize, turn: MapTurn, stepCm: number, widerCm?: number): string {
  const { w, h } = turnedBox(plot, turn);
  const line = (...ends: [x: number, y: number][]) =>
    ends
      .map(([x, y], i) => {
        const p = fromTurned({ x, y }, plot, turn);
        return `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`;
      })
      .join('');
  const places = (length: number) => {
    const all = Array.from({ length: Math.ceil(length / stepCm) - 1 }, (_, i) => (i + 1) * stepCm);
    return widerCm ? all.filter((cm) => cm % widerCm !== 0) : all;
  };
  return [
    ...places(w).map((x) => line([x, 0], [x, h])),
    ...places(h).map((y) => line([0, y], [w, y])),
  ].join('');
}

/** From the dark line to the light one beside it, on screen. */
const BESIDE_PX = 0.8;

/**
 * A line every metre, and closer ones down to `finestCm`, or to 10 cm in Edit mode, as soon as
 * there is room for them on the screen. Each is a dark line and a light one side by side, because grass hides the one and dark soil the other.
 */
export const Grid = memo(function Grid({
  plot,
  turn,
  zoom,
  finestCm,
  isEditing,
  clip,
}: {
  plot: PlotSize;
  turn: MapTurn;
  zoom: number;
  finestCm: GridStep;
  isEditing: boolean;
  /** The id of the clip that ends it where the plot does. */
  clip: string;
}) {
  const beside = `translate(${BESIDE_PX / zoom} ${BESIDE_PX / zoom})`;
  const lines = (weight: 'fine' | 'metre' | 'strong', stepCm: number, widerCm?: number) => {
    const d = gridPath(plot, turn, stepCm, widerCm);
    return (
      <g key={stepCm} className={`map-grid-${weight}`}>
        <path d={d} />
        <path className="map-grid-light" d={d} transform={beside} />
      </g>
    );
  };
  return (
    <g className="map-grid" clipPath={`url(#${clip})`} data-testid="map-grid">
      {fine.map(
        ({ stepCm, fromZoom }, i) =>
          ((stepCm >= finestCm && stepCm * zoom >= MIN_FINE_GAP_PX) ||
            (isEditing && zoom >= fromZoom)) &&
          lines('fine', stepCm, fine[i - 1]?.stepCm ?? METRE_CM),
      )}
      {METRE_CM * zoom >= MIN_GAP_PX && lines('metre', METRE_CM, STRONG_CM)}
      {lines('strong', STRONG_CM)}
    </g>
  );
});
