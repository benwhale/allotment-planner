/**
 * Which of the next few days is the one to sow or plant on. The season says which weeks are right,
 * and the weather which day of them, as far as a forecast can be trusted. Where the days are alike
 * there is nothing to say, because a day picked all the same would only look exact.
 */
import { addDays, monthOf } from '../dates';
import { formatDay, listOf } from '../reasons/format';
import type { ISODate, WeatherDay } from '../types';

/** Today and the four days after it. Rain further ahead than that is a guess. */
const DAYS_AHEAD = 4;
/** After this hour, today is over. */
const EVENING_HOUR = 18;

// RHS, "Getting established": wait until the soil has dried out a little. What sticks to a boot is
// too wet to work. How many millimetres that takes is a rule of thumb of our own.
const STICKY_MM = 5;
const STICKY_NEXT_DAY_MM = 10;
const SOAKED_IN_3_DAYS_MM = 20;
/** Less than this leaves a day as good as dry. */
const DRY_MM = 1;
/** This much waters seeds and plants in. */
const WATERS_IN_MM = 2;
/** This much in the two days after washes them out, or leaves a crust. */
const DOWNPOUR_MM = 15;
const LIKELY_PCT = 50;
/** From April to September the top of the soil dries out, and rain is a help. */
const DRY_MONTHS = [4, 9] as const;

type Weather = readonly WeatherDay[];

const daysFrom = (today: ISODate, first: number): ISODate[] =>
  Array.from({ length: DAYS_AHEAD + 1 - first }, (_, n) => addDays(today, n + first));

const dayOn = (weather: Weather, date: ISODate) => weather.find((day) => day.date === date);

/** What fell counts whole, however unlikely it had been. */
const rainOn = (weather: Weather, date: ISODate): number => {
  const day = dayOn(weather, date);
  if (!day) return 0;
  return day.kind === 'observed' || (day.rainProb ?? 100) >= LIKELY_PCT ? day.rainMm : 0;
};

/** For a job that has to wait for warmth: from when it need not. Null when nobody knows. */
export function waitWords(
  weather: Weather,
  today: ISODate,
  isHeldBackOn: (date: ISODate) => boolean,
): string | null {
  const days = daysFrom(today, 1);
  // The day after counts too, because a day is only as good as what follows it.
  if ([...days, addDays(today, DAYS_AHEAD + 1)].some((date) => !dayOn(weather, date))) return null;
  const first = days.find((date) => !isHeldBackOn(date));
  return first
    ? `It should be warm enough from about ${formatDay(first)}`
    : 'The next few days look no better';
}

type Kind = 'ideal' | 'fine' | 'poor';

function kindOf(weather: Weather, date: ISODate): Kind {
  const rain = rainOn(weather, date);
  const [last, ...earlier] = [1, 2, 3].map((n) => rainOn(weather, addDays(date, -n)));
  const lately = earlier.reduce((sum, mm) => sum + mm, last ?? 0);
  const after = [1, 2].map((n) => rainOn(weather, addDays(date, n)));
  const isSticky =
    rain >= STICKY_MM || (last ?? 0) >= STICKY_NEXT_DAY_MM || lately >= SOAKED_IN_3_DAYS_MM;
  if (isSticky || after.reduce((sum, mm) => sum + mm, 0) >= DOWNPOUR_MM) return 'poor';
  const month = monthOf(date);
  const isHelp = month >= DRY_MONTHS[0] && month <= DRY_MONTHS[1];
  const isWateredIn = after.some((mm) => mm >= WATERS_IN_MM);
  return isHelp && isWateredIn && rain < DRY_MM ? 'ideal' : 'fine';
}

/**
 * For a job that can be done now, the best days for it until `until`: 'Today or tomorrow looks
 * best: dry, with rain to follow'. Null when they are all alike.
 */
export function bestDayWords(
  weather: Weather,
  { today, until, hour = 12 }: { today: ISODate; until: ISODate; hour?: number | undefined },
  isHeldBackOn: (date: ISODate) => boolean,
): string | null {
  const days = daysFrom(today, hour < EVENING_HOUR ? 0 : 1).filter(
    (date) => date <= until && dayOn(weather, date) && !isHeldBackOn(date),
  );
  const kinds = days.map((date) => kindOf(weather, date));
  if (new Set(kinds).size < 2) return null;
  const best: Kind = kinds.includes('ideal') ? 'ideal' : 'fine';
  const names = days.filter((_, i) => kinds[i] === best).map((date) => nameOf(date, today));
  const why = best === 'ideal' ? 'dry, with rain to follow' : 'clear of the heaviest rain';
  const words = listOf(names, 'or');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} looks best: ${why}`;
}

const nameOf = (date: ISODate, today: ISODate): string => {
  if (date === today) return 'today';
  return date === addDays(today, 1) ? 'tomorrow' : formatDay(date);
};
