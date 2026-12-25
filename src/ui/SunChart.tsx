import { MONTH_NAMES, plural } from '../domain/reasons/format';
import { cn } from './cn';
import { Bar, Day, dayColumns, Key, Line, rem } from './day-bars';

export interface SunChartMonth {
  /** Of direct sun, on a clear day. */
  hours: number;
  /** What it would be with nothing in the way. */
  openHours: number;
}

/** The height of the longest day, in rem. */
const TALL = 5;
/** Less than this is not worth a bar. */
const NOTABLE_HOURS = 0.5;

/**
 * The sun on one place through the year: for each month the hours on a clear day, and hatched over
 * them the hours that something in the way keeps off. The figures stand under the months, and a
 * screen reader gets them as a list, so the chart needs no list beside it.
 */
export function SunChart({
  label,
  months,
  month,
}: {
  /** Names the list for a screen reader: "Sun on Bed 4 in each month". */
  label: string;
  /** From January to December. */
  months: readonly SunChartMonth[];
  /** The one that it is now, from 1 to 12. */
  month?: number;
}) {
  const most = Math.max(...months.map((m) => m.openHours));
  const tall = (hours: number) => rem((hours / most) * TALL);
  const keptOff = ({ hours, openHours }: SunChartMonth) => openHours - hours;
  const columns = dayColumns(months);
  return (
    <div className="text-label">
      <div aria-hidden>
        <div className="mb-2 flex gap-4 font-semibold">
          <Key swatch={sun}>hours of sun</Key>
          {months.some((m) => keptOff(m) >= NOTABLE_HOURS) && <Key swatch={kept}>in shade</Key>}
        </div>
        <div className="grid" style={columns}>
          {months.map((m, i) => (
            <Day key={MONTH_NAMES[i]} className="h-20 flex-col justify-end px-0.5">
              {keptOff(m) >= NOTABLE_HOURS && (
                <Bar of="kept" className={cn(kept, 'border-b-0')} style={tall(keptOff(m))} />
              )}
              {m.hours >= NOTABLE_HOURS && (
                <Bar of="sun" className={cn(sun, 'border-b-0')} style={tall(m.hours)} />
              )}
            </Day>
          ))}
        </div>
        <Line />
      </div>
      <ol aria-label={label} className="grid pt-1 text-center" style={columns}>
        {months.map((m, i) => (
          <li key={MONTH_NAMES[i]}>
            <span className="sr-only">{`${MONTH_NAMES[i]}: ${inWords(m)}`}</span>
            <span
              aria-hidden
              className={cn(
                'mx-auto block w-full max-w-5 font-semibold',
                month === i + 1 && 'bg-ink text-ground',
              )}
            >
              {MONTH_NAMES[i]?.charAt(0)}
            </span>
            <span aria-hidden>{Math.round(m.hours)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const sun = 'border-(length:--stroke) border-rule bg-(--sun-full)';
const kept = 'hatch border-(length:--stroke) border-rule text-ink';

function inWords({ hours, openHours }: SunChartMonth): string {
  const [shown, open] = [Math.round(hours), Math.round(openHours)];
  return shown < open
    ? `${shown} of ${plural(open, 'hour')} in the sun`
    : `${plural(shown, 'hour')} in the sun`;
}
