import { cn } from './cn';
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

/**
 * A drop filled to a level from 0 to 1, so the height of the water says it as well as the colour.
 * Its outline is 2 px on screen at any size. Decorative by default; give it a label when no words
 * stand beside it.
 */
export function DropletGauge({
  fill,
  label,
  className = 'size-6',
}: {
  fill: number;
  label?: string;
  className?: string;
}) {
  const y = waterline(fill);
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
      {/* The same drop, seen through a window that starts at the water line. */}
      <svg aria-hidden x={0} y={y} width={24} height={24 - y} viewBox={`0 ${y} 24 ${24 - y}`}>
        <path d={DROP_PATH} fill="currentColor" stroke="none" />
      </svg>
      <path d={DROP_PATH} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A bed's water state as a stamp: the drop in its square, and the word beside it. */
export function StateBadge({
  level,
  fill = usualFill[level],
  detail,
  inColumn,
}: {
  level: WaterLevel;
  /** Soil water as a share of full, when it is known. */
  fill?: number;
  /** Such as "in about 3 days". */
  detail?: string;
  /** At the end of a list's rows: one width for all, so that the squares stand in a column. */
  inColumn?: boolean;
}) {
  return (
    <Stamp
      tone={tones[level]}
      mark={<DropletGauge fill={fill} className="size-4" />}
      detail={detail}
      inColumn={inColumn}
    >
      {waterWords[level]}
    </Stamp>
  );
}
