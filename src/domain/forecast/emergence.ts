/** When seed that went straight into the ground should show, and when it is no longer coming. */
import { addDays } from '../dates';
import { choiceOf } from '../schedule';
import type { DateWindow, ISODate, Observation, Planting, WeatherDay } from '../types';
import { middleOf } from './estimate';
import type { ForecastContext } from './pace';
import { firstSeen, lastMissed } from './sightings';

/** Seed stands nearly still in soil that is colder than it needs. */
const COLD_DAY_COUNTS = 0.5;
/** After half as long again as usual, and at least a week more, not much more will come up. */
const PATIENCE_SHARE = 1.5;
const PATIENCE_DAYS = 7;

export interface Emergence {
  sown: ISODate;
  /** What the library says it takes, in days. */
  days: [number, number];
  /** From when it is worth looking until all of it should be up, in soil as cold as it has been. */
  window: DateWindow;
  /** From this day on, a bare row means that the seed has failed. */
  doubtful: ISODate;
}

/** Null for what was not sown in its bed, or when the crop does not say how long it takes. */
export function emergenceOf(planting: Planting, ctx: ForecastContext): Emergence | null {
  const sown = planting.actual.sowDirect;
  const { germinationDays: days, minSoilTempC } = choiceOf(planting, ctx).method;
  if (!sown || !days) return null;
  const isCold = coldDays(ctx.weather ?? [], minSoilTempC);
  const after = (count: number): ISODate => {
    let date = sown;
    for (let done = 0; done < count; date = addDays(date, 1)) {
      done += isCold(date) ? COLD_DAY_COUNTS : 1;
    }
    return date;
  };
  const usual = middleOf(days);
  const most = Math.max(days[1], usual * PATIENCE_SHARE, usual + PATIENCE_DAYS);
  return { sown, days, window: { from: after(usual), to: after(days[1]) }, doubtful: after(most) };
}

function coldDays(weather: readonly WeatherDay[], needC: number | undefined) {
  if (needC === undefined) return () => false;
  const cold = new Set(
    weather
      .filter(({ soilTemp6cmC }) => soilTemp6cmC !== undefined && soilTemp6cmC < needC)
      .map(({ date }) => date),
  );
  return (date: ISODate) => cold.has(date);
}

/** Somebody looked when it should long have been up, and saw nothing. Silence alone does not tell. */
export function hasNotComeUp(
  { doubtful }: Emergence,
  observations: readonly Observation[],
): boolean {
  const missed = lastMissed(observations, 'germinated');
  return missed !== null && missed >= doubtful && !isUp(observations);
}

/** It was seen above the ground, whatever it was that somebody noted of it. */
export const isUp = (observations: readonly Observation[]): boolean =>
  firstSeen(observations, 'germinated') !== null ||
  observations.some((o) => (o.milestone && !o.notYet) || o.heightCm !== undefined);
