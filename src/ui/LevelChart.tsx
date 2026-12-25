import type { ISODate } from '../domain/types';
import { cn } from './cn';
import { Bar, Day, DayLetters, dayColumns, Key, Line, rem, sides } from './day-bars';

export interface LevelChartDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /** At the end of the day. For today, now. */
  levelL: number;
  /** What was taken out that day. */
  drawnL: number;
}

/** From the foot to the rim, in rem. */
const TALL = 5;
/** What is used in a day is a small step down. What rain brings is a large one up. */
const SMALL_STEP_REM = 0.4;
/** Less than this in a day is not worth a bar. */
const NOTABLE_L = 1;

/**
 * How full a water butt is, day by day: one level between its rim and its foot, as in the butt. What
 * was taken out on a day is hatched over what it left. What is still to come is dashed.
 *
 * It is made of boxes, so that its words keep the sizes of the kit. A screen reader gets the label
 * alone, so list the days beside it as well.
 */
export function LevelChart({
  days,
  capacityL,
  label,
}: {
  days: readonly LevelChartDay[];
  capacityL: number;
  label: string;
}) {
  const tall = (litres: number) => (Math.min(litres, capacityL) / capacityL) * TALL;
  const levels = days.map((d) => tall(d.levelL));
  const isUsed = (day: LevelChartDay) => day.drawnL >= NOTABLE_L;
  return (
    <div role="img" aria-label={label} className="grid grid-cols-[1fr_auto] gap-x-2 text-label">
      <div className="col-span-2 mb-2 flex gap-4 font-semibold">
        <Key swatch="bg-water">in it</Key>
        {days.some((d) => d.when !== 'forecast' && isUsed(d)) && (
          <Key swatch="hatch border-(length:--stroke) border-water text-water">taken out</Key>
        )}
      </div>

      <div>
        <Line />
        <div className="grid" style={dayColumns(days)}>
          {days.map((day, i) => (
            <Day key={day.date} className="h-20 flex-col justify-end">
              {day.when !== 'forecast' && isUsed(day) && (
                <Bar
                  of="taken"
                  className="hatch border-(length:--stroke) border-b-0 border-water text-water"
                  style={rem(tall(day.levelL + day.drawnL) - tall(day.levelL))}
                />
              )}
              <Bar
                of="level"
                className={
                  day.when === 'forecast'
                    ? cn(
                        'border-t-(length:--stroke) border-dashed border-water',
                        sides(levels, i, SMALL_STEP_REM),
                      )
                    : 'bg-water'
                }
                style={rem(levels[i] ?? 0)}
              />
            </Day>
          ))}
        </div>
        <Line />
        <DayLetters
          days={days}
          ahead={
            days.some((d) => d.when === 'forecast' && isUsed(d))
              ? 'If you use it as now'
              : 'Forecast'
          }
        />
      </div>

      {/* Each name is level with its line. */}
      <div className="font-semibold">
        <Line className="invisible" />
        <div className="flex h-20 flex-col justify-between">
          <span className="-translate-y-1/2">Full</span>
          <span className="translate-y-1/2">Empty</span>
        </div>
      </div>
    </div>
  );
}
