import type { ISODate } from '../domain/types';
import { cn } from './cn';
import { Bar, Day, DayLetters, dayColumns, Key, Line, rem, sides } from './day-bars';
import type { WaterLevel } from './Water';

export interface WaterChartDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /** Dry soil only counts as short of water on a day that asks for some: not for ripening onions. */
  state: WaterLevel;
  /** Rain that fell, or that is likely. */
  rainMm: number;
  /** For today: rain that is likely yet, on top of `rainMm`. */
  rainLaterMm?: number;
  wateredMm: number;
  /** 0 = the soil is full, 1 = the plants need water, 2 = nothing left. */
  dryness: number;
}

/** Heights in rem. */
const RAIN = 3;
const SPARE = 3.75;
const SHORT = 1.5;
/** The scale for rain covers at least this much, so that a shower does not look like a storm. */
const LEAST_SCALE_MM = 10;
/** Less than this in a day is not worth a bar. */
const NOTABLE_MM = 0.5;

const totalMm = ({ rainMm, rainLaterMm = 0, wateredMm }: WaterChartDay) =>
  rainMm + rainLaterMm + wateredMm;

/**
 * A bed's water, day by day, in one picture. Rain and watering stand on the ground as bars. Under
 * them is the water to spare in the soil, joined up into one level, which drains down to the line
 * where the plants need watering. Below that line they go short. What is still to come is dashed,
 * as everything not yet real is.
 *
 * It is made of boxes, so that its words keep the sizes of the kit. A screen reader gets the label
 * alone, so list the days beside it as well.
 */
export function WaterChart({ days, label }: { days: readonly WaterChartDay[]; label: string }) {
  const most = Math.max(LEAST_SCALE_MM, ...days.map(totalMm));
  /** A bar's height on the scale for rain. */
  const tall = (mm: number) => rem((mm / most) * RAIN);
  const columns = dayColumns(days);
  const spare = days.map((d) => Math.min(1, Math.max(0, 1 - d.dryness)) * SPARE);
  const short = days.map((d) => (isShort(d) ? Math.min(1, d.dryness - 1) * SHORT : 0));

  return (
    <div role="img" aria-label={label} className="grid grid-cols-[1fr_auto] gap-x-2 text-label">
      <div className="col-span-2 mb-1 flex gap-4 font-semibold">
        <Key swatch="bg-water">mm of rain</Key>
        {days.some((d) => d.wateredMm >= NOTABLE_MM) && (
          <Key swatch="hatch border-(length:--stroke) border-water text-water">mm of watering</Key>
        )}
      </div>

      <div>
        <div className="grid" style={columns}>
          {days.map((day) => {
            const { date, when, rainMm, rainLaterMm: later = 0, wateredMm } = day;
            return (
              <Day key={date} className="h-17 flex-col justify-end px-0.5 text-center">
                {Math.max(rainMm, later, wateredMm) >= NOTABLE_MM && (
                  // It may be wider than its day, and must not wrap: a second line would push the
                  // bars down.
                  <span className="-mx-4 font-semibold whitespace-nowrap">
                    {Math.round(totalMm(day))}
                  </span>
                )}
                {later >= NOTABLE_MM && (
                  <Bar of="rain-later" className={toCome} style={tall(later)} />
                )}
                {wateredMm >= NOTABLE_MM && (
                  <Bar
                    of="watering"
                    className="hatch border-(length:--stroke) border-water text-water"
                    style={tall(wateredMm)}
                  />
                )}
                {rainMm >= NOTABLE_MM && (
                  <Bar
                    of="rain"
                    className={when === 'forecast' ? toCome : 'bg-water'}
                    style={tall(rainMm)}
                  />
                )}
              </Day>
            );
          })}
        </div>
        <Line />
        <div className="grid" style={columns}>
          {days.map(({ date, when, dryness }, i) => (
            <Day key={date} className="h-15 items-end">
              {dryness < 1 && (
                <Bar
                  of="spare"
                  className={
                    when === 'forecast'
                      ? cn('border-t-(length:--stroke) border-dashed border-water', sides(spare, i))
                      : 'bg-water'
                  }
                  style={rem(spare[i] ?? 0)}
                />
              )}
            </Day>
          ))}
        </div>
        <Line />
        <div className="grid" style={columns}>
          {days.map((day, i) => (
            <Day key={day.date} className="h-6 items-start">
              {isShort(day) && (
                <Bar
                  of="short"
                  className={
                    day.when === 'forecast'
                      ? cn('border-b-(length:--stroke) border-dashed border-alert', sides(short, i))
                      : 'bg-alert'
                  }
                  style={rem(short[i] ?? 0)}
                />
              )}
            </Day>
          ))}
        </div>
        <DayLetters days={days} ahead="If you don’t water" />
      </div>

      {/* Each name is level with its line. */}
      <div className="w-13 font-semibold">
        <div className="flex h-17 items-end">
          <span className="translate-y-1/2">Soil full</span>
        </div>
        <Line className="invisible" />
        <div className="flex h-15 items-end">
          <span className="translate-y-1/2">Water needed</span>
        </div>
      </div>
    </div>
  );
}

const isShort = ({ dryness, state }: WaterChartDay) => dryness >= 1 && state === 'today';

/** Rain to come, standing on the ground or on what has fallen. */
const toCome = 'border-(length:--stroke) border-b-0 border-dashed border-water';
