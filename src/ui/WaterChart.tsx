import type { ReactNode } from 'react';
import { formatDay } from '../domain/reasons';
import type { ISODate } from '../domain/types';
import { cn } from './cn';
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

/** Heights in rem, so that the bars grow with the letters when the phone's text is set larger. */
const RAIN = 3;
const SPARE = 3.75;
const SHORT = 1.5;
/** The scale for rain covers at least this much, so that a shower does not look like a storm. */
const LEAST_SCALE_MM = 10;
/** Less than this in a day is not worth a bar. */
const NOTABLE_MM = 0.5;

const rem = (height: number) => ({ height: `${Math.round(height * 100) / 100}rem` });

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
  const columns = { gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` };
  const firstAhead = days.findIndex((d) => d.when === 'forecast') + 1;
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
        <div className="grid pt-1 text-center font-semibold" style={columns}>
          {days.map(({ date, when }) => (
            <span
              key={date}
              className={cn('mx-auto w-full max-w-5', when === 'today' && 'bg-ink text-ground')}
            >
              {formatDay(date).charAt(0)}
            </span>
          ))}
          {firstAhead > 0 && (
            <span className="text-left whitespace-nowrap" style={{ gridColumnStart: firstAhead }}>
              If you don’t water
            </span>
          )}
        </div>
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

/** Joins the dashed level up where it steps: the taller of two days draws the side between them. */
function sides(heights: readonly number[], i: number): string {
  const [before = 0, own = 0, after = own] = [heights[i - 1], heights[i], heights[i + 1]];
  return cn(
    before < own && 'border-l-(length:--stroke)',
    after < own && 'border-r-(length:--stroke)',
  );
}

/** Rain to come, standing on the ground or on what has fallen. */
const toCome = 'border-(length:--stroke) border-b-0 border-dashed border-water';

function Key({ swatch, children }: { swatch: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-3.5', swatch)} />
      {children}
    </span>
  );
}

const Line = ({ className }: { className?: string }) => (
  <div className={cn('border-t-(length:--stroke) border-rule', className)} />
);

const Day = ({ className, children }: { className: string; children: ReactNode }) => (
  <div className={cn('flex', className)}>{children}</div>
);

interface BarProps {
  of: 'rain' | 'rain-later' | 'watering' | 'spare' | 'short';
  className: string;
  style: { height: string };
}

/** Never so low that it cannot be seen. Moves when a watering is logged. */
const Bar = ({ of, className, style }: BarProps) => (
  <span
    data-bar={of}
    className={cn('block min-h-0.75 w-full transition-[height] duration-200 ease-ui', className)}
    style={style}
  />
);
