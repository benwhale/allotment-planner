/** The marks that stand on the plot while sketching: a tile for each crop, and a sign for a bed. */
import { Glyph, stageToDraw } from '@/art';
import type { Crop } from '@/domain/types';
import type { Flag } from '../flags';
import type { Sign } from '../signs';

/** A white square with a key line, which stays white in every theme, as the names of the beds do. */
function Plate({
  px,
  isInk = false,
  isDashed = false,
}: {
  px: number;
  isInk?: boolean;
  isDashed?: boolean;
}) {
  return (
    <>
      <rect
        x={-px / 2}
        y={-px / 2}
        width={px}
        height={px}
        fill={isInk ? 'var(--map-plate-ink)' : 'var(--map-plate)'}
      />
      <rect
        x={-px / 2 + 0.75}
        y={-px / 2 + 0.75}
        width={px - 1.5}
        height={px - 1.5}
        fill="none"
        stroke={isInk ? 'var(--map-plate)' : 'var(--map-key)'}
        strokeWidth={1.5}
        {...(isDashed && { strokeDasharray: '3 2' })}
      />
    </>
  );
}

/** What shows of the plate round a crop or a sign. */
const PLATE_EDGE_PX = 3;

/** Over the corner of a tile, so that most of it is on the soil and not on the crop. */
const FLAG_PX = 13;
/** '+2' has to be read, so it is a little larger than a sign. */
const COUNT = { px: 11, w: 18, h: 13 };

/**
 * A crop where it grows, with the picture that it has everywhere else. Dashed when it is not there
 * yet on the day that is drawn. A plan that is not in a good place has the sign of such a bed on
 * its upper corner, and the lower one says how many other crops grow among it.
 */
export function CropMark({
  crop,
  px,
  others = 0,
  isPlanned = false,
  isInHand = false,
  flag,
}: {
  crop: Pick<Crop, 'glyph' | 'colour' | 'harvest'>;
  px: number;
  others?: number;
  isPlanned?: boolean | undefined;
  isInHand?: boolean;
  flag?: Flag | undefined;
}) {
  const inner = px - 2 * PLATE_EDGE_PX;
  return (
    <>
      <Plate px={px} isInk={isInHand} isDashed={isPlanned} />
      <rect x={-inner / 2} y={-inner / 2} width={inner} height={inner} fill="var(--map-soil)" />
      <g transform={`translate(${-inner / 2} ${-inner / 2})`}>
        <Glyph
          glyph={crop.glyph}
          accent={crop.colour}
          stage={stageToDraw(crop, 4)}
          size={inner}
          ground="none"
        />
      </g>
      {flag && (
        <g transform={`translate(${px / 2 - 2} ${2 - px / 2})`}>
          <SignMark sign={flag === 'avoid' ? 'poor' : 'possible'} px={FLAG_PX} edge={1.5} />
        </g>
      )}
      {others > 0 && (
        <g transform={`translate(${px / 2 - 2} ${px / 2 - 2})`}>
          <rect
            x={-COUNT.w / 2}
            y={-COUNT.h / 2}
            width={COUNT.w}
            height={COUNT.h}
            fill="var(--map-plate-ink)"
          />
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={COUNT.px}
            fontWeight={700}
            fill="var(--map-plate)"
          >
            +{others}
          </text>
        </g>
      )}
    </>
  );
}

/** Drawn on 24 by 24, as the icons are. */
const drawings: Record<Sign, string> = {
  best: 'M12 2.6l2.9 6 6.5.9-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.1 1.1-6.5L2.6 9.5l6.5-.9z',
  good: 'M3 10.5h4V21H3zM9 21V10.5L13 2.5c1.7 0 2.7 1.2 2.7 2.8L15 9h4.3c1.3 0 2.2 1.2 1.9 2.5l-1.7 7.6c-.3 1.1-1.2 1.9-2.3 1.9z',
  possible: 'M12 3l10 18H2z',
  poor: 'M5 5l14 14M19 5L5 19',
};

/** How well a bed suits the crop in hand. The shape says it, and the colour only helps. */
export function SignMark({
  sign,
  px,
  edge = PLATE_EDGE_PX,
}: {
  sign: Sign;
  px: number;
  edge?: number;
}) {
  const scale = (px - 2 * edge) / 24;
  const isLine = sign === 'poor';
  return (
    <>
      <Plate px={px} />
      <g transform={`scale(${scale}) translate(-12 -12)`}>
        <path
          d={drawings[sign]}
          fill={isLine ? 'none' : sign === 'possible' ? 'var(--caution)' : 'var(--map-plate-ink)'}
          stroke="var(--map-plate-ink)"
          strokeWidth={isLine ? 4.5 : 2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {sign === 'possible' && (
          <path
            d="M12 9.5v5M12 17.9v.1"
            stroke="var(--map-plate-ink)"
            strokeWidth={2.5}
            strokeLinecap="round"
          />
        )}
      </g>
    </>
  );
}

/** The same sign beside its words, for the key. */
export const SignPicture = ({ sign, size = 22 }: { sign: Sign; size?: number }) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
    className="shrink-0"
  >
    <SignMark sign={sign} px={size} />
  </svg>
);
