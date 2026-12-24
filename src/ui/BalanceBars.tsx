import { cn } from './cn';

/** Blue is water that came, hatched is what went, and dashed is still to come. */
export type BalanceLook = 'water' | 'lost' | 'ahead';

export interface BalanceBar {
  /** "Rain", "Lost to sun and wind". */
  label: string;
  value: number;
  look: BalanceLook;
}

const looks: Record<BalanceLook, string> = {
  water: 'bg-water',
  lost: 'hatch border-(length:--stroke) border-rule text-ink',
  ahead: 'border-(length:--stroke) border-dashed border-water',
};

/**
 * Amounts that only mean something together, such as rain against loss: bars on one shared scale,
 * each with its figure and its word. Say what they come to in a sentence beside them.
 */
export function BalanceBars({
  label,
  unit,
  bars,
}: {
  /** Names the group for a screen reader: "Water in the last 7 days". */
  label: string;
  unit: string;
  bars: readonly BalanceBar[];
}) {
  const most = Math.max(...bars.map((b) => b.value));
  return (
    <ul aria-label={label} className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2">
      {bars.map(({ label: name, value, look }) => (
        <li key={name} className="col-span-2 grid grid-cols-subgrid items-start">
          <span className="text-right whitespace-nowrap">
            <span className="font-display text-heading">
              {value.toLocaleString('en-GB', { maximumFractionDigits: 1 })}
            </span>{' '}
            <span className="text-small font-semibold">{unit}</span>
          </span>
          <span>
            {/* Nothing is a thin line, so that the row still reads as a bar on the same scale. */}
            <span
              aria-hidden
              className={cn('mt-1 block h-5.5 min-w-0.75', looks[look])}
              style={{ width: `${most > 0 ? (value / most) * 100 : 0}%` }}
            />
            <span className="block text-small">{name}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
