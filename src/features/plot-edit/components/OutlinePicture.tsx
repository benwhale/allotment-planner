import type { Polygon } from '@/domain/types';
import type { MapTurn } from '@/map';
import { LETTER_PX, pictureOf } from '../model/picture';
import { letterOf } from '../model/sides';

const SIZE = { w: 320, h: 156 };
const CORNER_PX = 16;

/**
 * The outline with the same letters as on the map. The sheet covers the map while a length is typed,
 * and this stays in view above the fields.
 */
export function OutlinePicture({
  shape,
  turn,
  side,
  corner,
}: {
  shape: Polygon;
  turn: MapTurn;
  /** The one that is being measured is drawn heavily. */
  side: number | null;
  /** The one that the arrows move has a block on it. */
  corner: number | null;
}) {
  const { corners, letters } = pictureOf(shape, turn, SIZE);
  const [from, to] = side === null ? [] : [corners[side], corners[(side + 1) % corners.length]];
  const block = corner === null ? undefined : corners[corner];
  return (
    <svg
      aria-hidden
      data-testid="outline-picture"
      viewBox={`0 0 ${SIZE.w} ${SIZE.h}`}
      className="mx-auto block w-full max-w-80 text-ink"
      stroke="currentColor"
    >
      <path
        d={`M${corners.map(({ x, y }) => `${x} ${y}`).join('L')}Z`}
        className="fill-wash"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {from && to && (
        <path d={`M${from.x} ${from.y}L${to.x} ${to.y}`} strokeWidth={9} strokeLinecap="square" />
      )}
      {block && (
        <rect
          x={block.x - CORNER_PX / 2}
          y={block.y - CORNER_PX / 2}
          width={CORNER_PX}
          height={CORNER_PX}
          fill="currentColor"
        />
      )}
      {letters.map(({ x, y }, i) => (
        <g key={letterOf(i)} transform={`translate(${x} ${y})`} stroke="none">
          <rect
            x={-LETTER_PX / 2}
            y={-LETTER_PX / 2}
            width={LETTER_PX}
            height={LETTER_PX}
            fill="currentColor"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={14}
            fontWeight={700}
            className="fill-ground"
          >
            {letterOf(i)}
          </text>
        </g>
      ))}
    </svg>
  );
}
