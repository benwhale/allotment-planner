/**
 * What a printed plan has in its corner, each on a plate of its own: a point to the north and a
 * bar to measure with (docs/02-design.md §5.2).
 */
import { useState } from 'react';
import { formatLength, type LengthUnit } from '../ui/format';
import { SWING } from './surface';

/** Eight ways, clockwise from the top of the screen. */
const ways = [
  'up',
  'up and to the right',
  'to the right',
  'down and to the right',
  'down',
  'down and to the left',
  'to the left',
  'up and to the left',
];

const mod = (n: number, by: number) => ((n % by) + by) % by;

/** From the middle of the plate to the middle of the N, which stands in the gap of the ring. */
const RING_PX = 14.5;
const onRing = (deg: number, px = RING_PX) => {
  const a = (deg * Math.PI) / 180;
  return `${(px * Math.sin(a)).toFixed(2)} ${(-px * Math.cos(a)).toFixed(2)}`;
};
/** Runs round from the N, clockwise as the map turns, and its head stops short of it. */
const RING = `M${onRing(36)}A${RING_PX} ${RING_PX} 0 1 1 ${onRing(310)}`;
const RING_HEAD = `M${onRing(295, RING_PX + 4.2)}L${onRing(310)}L${onRing(289, RING_PX - 3.2)}`;

/**
 * Points to the north, and turns the map a quarter when it is pressed: the ring round the needle is
 * an arrow, because a compass alone does not look like something that turns the map.
 */
export function NorthPoint({
  bearingDeg,
  isSwinging = false,
  onPress,
}: {
  /** How far north is turned from the top of the screen, clockwise. */
  bearingDeg: number;
  /** Turns along with the plot, which is being turned for somebody to see. */
  isSwinging?: boolean;
  onPress: () => void;
}) {
  const bearing = mod(bearingDeg, 360);
  // Counted on from where it stands, so that it goes the short way round, as the plot does.
  const [angle, setAngle] = useState(bearing);
  const further = mod(bearing - angle + 180, 360) - 180;
  if (Math.abs(further) > 0.01) setAngle(angle + further);
  const turned = (deg: number) => ({
    transform: `rotate(${deg}deg)`,
    transition: isSwinging ? `transform ${SWING.duration}ms ${SWING.easing}` : 'none',
  });
  return (
    <button
      type="button"
      className="map-north"
      aria-label={`Turn the map. North is ${ways[Math.round(bearing / 45) % 8]}`}
      title="Turn the map"
      onClick={onPress}
    >
      <svg aria-hidden="true" width="44" height="44" viewBox="-22 -22 44 44">
        <g style={turned(angle)}>
          <path className="map-north-needle" d="M0 -7 4.8 6.5 0 4 -4.8 6.5Z" />
          <path className="map-north-line" d={RING + RING_HEAD} />
          {/* The letter stays upright. It is drawn, so that it sits exactly on the ring. */}
          <g transform={`translate(${onRing(0)})`}>
            <path
              className="map-north-line"
              d="M-3.4 4.4V-4.4L3.4 4.4V-4.4"
              style={turned(-angle)}
            />
          </g>
        </g>
      </svg>
    </button>
  );
}

const FOOT_CM = 30.48;

/** The longest round length that is at most this many pixels long, in centimetres. */
export function scaleBarCm(zoom: number, longestPx: number, unit: LengthUnit): number {
  const unitCm = unit === 'ft' ? FOOT_CM : 1;
  const longest = longestPx / zoom / unitCm;
  const power = 10 ** Math.floor(Math.log10(longest));
  const step = [5, 2, 1].find((n) => n * power <= longest) ?? 1;
  return step * power * unitCm;
}

const BAR_PX = 7;

/** A round length at the zoom of the map, in four parts. */
export function ScaleBar({
  zoom,
  longestPx,
  unit,
}: {
  zoom: number;
  longestPx: number;
  unit: LengthUnit;
}) {
  const cm = scaleBarCm(zoom, longestPx, unit);
  const words = formatLength(cm, unit);
  const width = cm * zoom;
  return (
    <div className="map-scale" role="img" aria-label={`Scale bar, ${words}`}>
      <span aria-hidden="true">{words}</span>
      <svg aria-hidden="true" width={width} height={BAR_PX}>
        <rect className="map-scale-bar" width={width} height={BAR_PX} />
        {[0, 2].map((part) => (
          <rect
            key={part}
            className="map-scale-ink"
            x={(part * width) / 4}
            width={width / 4}
            height={BAR_PX}
          />
        ))}
      </svg>
    </div>
  );
}

/** A piece of the dashed line round a root zone, to stand beside the words that explain it. */
export function RootsKey() {
  return (
    <svg aria-hidden="true" className="map-line-key" width="36" height="8">
      <path d="M0 4H36" />
      <path d="M0 4H36" />
    </svg>
  );
}
