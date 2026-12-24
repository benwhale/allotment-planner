import { cn } from './cn';

/** The four plain words for soil moisture. `domain/water` decides which applies. */
export type WaterLevel = 'wet' | 'fine' | 'soon' | 'today';

export const waterWords: Record<WaterLevel, string> = {
  wet: 'Wet',
  fine: 'Fine',
  soon: 'Water soon',
  today: 'Water today',
};

const badge: Record<WaterLevel, string> = {
  wet: 'bg-water-soft text-water-deep',
  fine: 'bg-leaf-soft text-leaf',
  soon: 'bg-amber-soft text-amber',
  today: 'bg-alert-soft text-alert',
};

const usualFill: Record<WaterLevel, number> = { wet: 1, fine: 0.7, soon: 0.35, today: 0.1 };

const DROP = 'M12 2.5C12 2.5 4.5 11 4.5 15.5a7.5 7.5 0 0 0 15 0C19.5 11 12 2.5 12 2.5Z';
const TOP = 2.5;
const HEIGHT = 20.5;

/**
 * A droplet filled to a level from 0 to 1. The height of the fill says it as well as the colour.
 * Decorative by default; give it a label when no words stand beside it.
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
  const level = Math.min(1, Math.max(0, fill));
  const y = TOP + HEIGHT * (1 - level);
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn('shrink-0', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d={DROP} fill="currentColor" opacity={0.2} />
      {/* The same drop, cut off at the water line. */}
      <path d={DROP} fill="currentColor" style={{ clipPath: `inset(${(y / 24) * 100}% 0 0 0)` }} />
      <path d={DROP} fill="none" stroke="currentColor" strokeWidth={1.75} />
    </svg>
  );
}

/** A bed's water state in a word, a drop and a colour. */
export function StateBadge({
  level,
  fill = usualFill[level],
  detail,
}: {
  level: WaterLevel;
  /** Soil water as a share of full, when it is known. */
  fill?: number;
  /** Such as "in about 3 days". */
  detail?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-small font-semibold',
        badge[level],
      )}
    >
      <DropletGauge fill={fill} className="size-4" />
      {waterWords[level]}
      {detail && <span className="font-medium">{detail}</span>}
    </span>
  );
}
