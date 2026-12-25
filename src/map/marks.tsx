/**
 * Plates that a layer puts on the map as the `content` of a mark: a letter for each of several
 * places, and how full a water butt is. They are as large as the plates of names, and stay upright.
 */
import { BUTT_PATH, buttWater } from '../ui/icons/butt';
import { NAME_PX, PLATE_PX } from './labels';

/** As large as the drop on the plate of a bed. */
const BUTT_PX = PLATE_PX * 0.76;
/** From the middle of a plate down to the line that a figure stands on. */
const BASELINE_PX = NAME_PX * 0.35;

const square = { x: -PLATE_PX / 2, y: -PLATE_PX / 2, width: PLATE_PX, height: PLATE_PX };

/** A letter, because many a bed has a number. The one that is chosen is reversed. */
export function PlateMark({
  text,
  isChosen,
  shift = 0,
}: {
  text: string;
  isChosen?: boolean;
  /** Plates to the right of its place, to stand beside another one. */
  shift?: number;
}) {
  return (
    <g
      className={isChosen ? 'map-chosen' : undefined}
      transform={`translate(${shift * PLATE_PX} 0)`}
    >
      <rect className="map-plate map-key" {...square} />
      <text className="map-name" fontSize={NAME_PX} textAnchor="middle" y={BASELINE_PX}>
        {text}
      </text>
    </g>
  );
}

/**
 * A water butt from the side, filled from 0 to 1: the square at the end of a bed's plate, for a butt.
 * One that nobody knows the level of, or that is only a place for a butt, is dashed.
 */
export const ButtMark = ({ fill }: { fill: number | null }) => (
  <g>
    <rect className="map-water map-key" {...square} />
    <g
      className="map-drop"
      transform={`translate(${-BUTT_PX / 2} ${-BUTT_PX / 2}) scale(${BUTT_PX / 24})`}
    >
      {fill !== null && <path className="map-drop-water" d={buttWater(fill)} />}
      <path
        className="map-drop-edge"
        d={BUTT_PATH}
        strokeDasharray={fill === null ? '4 2.5' : undefined}
      />
    </g>
  </g>
);
