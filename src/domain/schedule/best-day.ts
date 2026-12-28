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
/** This much waters seeds and plants in. A downpour washes them out. */
const WATERS_IN_MM = [2, 15] as const;
const LIKELY_PCT = 50;
/** From April to September the top of the soil dries out, and rain is a help. */
const DRY_MONTHS = [4, 9] as const;

type Weather = readonly WeatherDay[];

const daysFrom = (today: ISODate, first: number): ISODate[] =>
  Array.from({ length: DAYS_AHEAD + 1 - first }, (_, n) => addDays(today, n + first));

const dayOn = (weather: Weather, date: ISODate) => weather.find((day) => day.date === date);

const rainOn = (weather: Weather, date: ISODate): number => {
  const day = dayOn(weather, date);
  return day && (day.rainProb ?? 100) >= LIKELY_PCT ? day.rainMm : 0;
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

type Kind = 'ideal' | 'fine' | 'wet';

function kindOf(weather: Weather, date: ISODate): Kind {
  const rain = rainOn(weather, date);
  if (rain >= STICKY_MM || rainOn(weather, addDays(date, -1)) >= STICKY_NEXT_DAY_MM) return 'wet';
  const month = monthOf(date);
  const [least, most] = WATERS_IN_MM;
  const after = [1, 2].map((n) => rainOn(weather, addDays(date, n)));
  const isWateredIn = after.some((mm) => mm >= least) && after.every((mm) => mm <= most);
  const isHelp = month >= DRY_MONTHS[0] && month <= DRY_MONTHS[1];
  return isHelp && isWateredIn && rain < least ? 'ideal' : 'fine';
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
  const why =
    best === 'ideal'
      ? 'dry, with rain to follow'
      : 'rain leaves the ground too wet on the other days';
  const words = listOf(names, 'or');
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${names.length > 1 ? 'look' : 'looks'} best: ${why}`;
}

const nameOf = (date: ISODate, today: ISODate): string => {
  if (date === today) return 'today';
  return date === addDays(today, 1) ? 'tomorrow' : formatDay(date);
};
