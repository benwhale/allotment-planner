import { cn } from './cn';
import { BUTT_PATH, buttWaterline } from './icons/butt';
import { DROP_PATH, waterline } from './icons/drop';
import { Stamp, type StampTone } from './Stamp';

/** The four plain words for soil moisture. `domain/water` decides which applies. */
export type WaterLevel = 'wet' | 'fine' | 'soon' | 'today';

export const waterWords: Record<WaterLevel, string> = {
  wet: 'Wet',
  fine: 'Fine',
  soon: 'Water soon',
  today: 'Water today',
};

const tones: Record<WaterLevel, StampTone> = {
  wet: 'water',
  fine: 'water',
  soon: 'soon',
  today: 'today',
};

/** The drop empties as the bed dries: full, two thirds, one third, empty. */
const usualFill: Record<WaterLevel, number> = { wet: 1, fine: 2 / 3, soon: 1 / 3, today: 0 };

interface GaugeProps {
  /** From 0 to 1. */
  fill: number;
  /** Not there yet, or not known, so its outline is dashed. */
  isPlanned?: boolean;
  label?: string;
  className?: string;
}

/**
 * A shape in a 24 by 24 box, solid from its foot up to a line. Its outline is 2 px on screen at any
 * size. Decorative by default; give it a label when no words stand beside it.
 */
function Gauge({
  shape,
  y,
  isPlanned,
  label,
  className = 'size-6',
}: Omit<GaugeProps, 'fill'> & {
  shape: string;
  /** Where the water stands. */
  y: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn('shrink-0', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinejoin="round"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* The same shape, seen through a window that starts at the water line. */}
      <svg aria-hidden x={0} y={y} width={24} height={24 - y} viewBox={`0 ${y} 24 ${24 - y}`}>
        <path d={shape} fill="currentColor" stroke="none" />
      </svg>
      <path
        d={shape}
        vectorEffect="non-scaling-stroke"
        strokeDasharray={isPlanned ? '4 2.5' : undefined}
      />
    </svg>
  );
}

/** How wet a bed is: a drop, so the height of the water in it says it as well as the colour. */
export const DropletGauge = ({ fill, ...props }: GaugeProps) => (
  <Gauge shape={DROP_PATH} y={waterline(fill)} {...props} />
);

/** How full a water butt is, as it would look with a glass side. */
export const ButtGauge = ({ fill, ...props }: GaugeProps) => (
  <Gauge shape={BUTT_PATH} y={buttWaterline(fill)} {...props} />
);

/** A bed's water state as a stamp: the drop in its square, and the word beside it. */
export function StateBadge({
  level,
  canWait,
  fill = usualFill[level],
  detail,
  inColumn,
}: {
  level: WaterLevel;
  /** It is dry, but rain may see to it, so the stamp does not ask anybody for water. */
  canWait?: boolean;
  /** Soil water as a share of full, when it is known. */
  fill?: number;
  /** Such as "in about 3 days". */
  detail?: string;
  /** At the end of a list's rows: one width for all, so that the squares stand in a column. */
  inColumn?: boolean;
}) {
  const isLeftToRain = canWait && (level === 'soon' || level === 'today');
  return (
    <Stamp
      tone={isLeftToRain ? 'quiet' : tones[level]}
      mark={<DropletGauge fill={fill} className="size-4" />}
      detail={detail}
      inColumn={inColumn}
    >
      {isLeftToRain ? 'Dry' : waterWords[level]}
    </Stamp>
  );
}
