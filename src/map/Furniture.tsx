/**
 * What a printed plan has in its corner, each on a plate of its own: a point to the north and a
 * bar to measure with (docs/02-design.md §5.2).
 */
import { formatLength, type LengthUnit } from '../ui/format';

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

/** From the middle of the plate to the middle of the N. */
const LETTER_PX = 11.5;

/** Points to the north, and turns the map a quarter when it is pressed. */
export function NorthPoint({
  bearingDeg,
  onPress,
}: {
  /** How far north is turned from the top of the screen, clockwise. */
  bearingDeg: number;
  onPress: () => void;
}) {
  const bearing = ((bearingDeg % 360) + 360) % 360;
  const a = (bearing * Math.PI) / 180;
  const letter = { x: LETTER_PX * Math.sin(a), y: -LETTER_PX * Math.cos(a) };
  return (
    <button
      type="button"
      className="map-north"
      aria-label={`Turn the map. North is ${ways[Math.round(bearing / 45) % 8]}`}
      title="Turn the map"
      onClick={onPress}
    >
      <svg aria-hidden="true" width="44" height="44" viewBox="-22 -22 44 44">
        <g transform={`rotate(${bearing})`}>
          <path className="map-north-lit" d="M0 -4 6.5 16 0 12.5Z" />
          <path className="map-north-ink" d="M0 -4 -6.5 16 0 12.5Z" />
        </g>
        {/* The letter stays upright. It is drawn, so that it sits exactly on the line. */}
        <path
          className="map-north-letter"
          d="M-3.4 4.4V-4.4L3.4 4.4V-4.4"
          transform={`translate(${letter.x} ${letter.y})`}
        />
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
