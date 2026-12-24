/** Watering in plain words, so that the bed sheet, Today and the map all put it the same way. */
import { addDays } from '../dates';
import { describeReasons, formatDay, plural, type ReasonNames } from '../reasons';
import type { ISODate, Plot, WateringEvent, WateringMethod } from '../types';
import type { WateringAdvice } from './advice';
import { cansFor, howMany } from './amounts';
import type { BedWater, WaterDay } from './bed-water';
import type { LeaveDry } from './crop-demand';
import { LIKELY_PCT } from './timeline';

type Defaults = Plot['defaults'];

/** Less rain than this in a day is not worth a word, or a bar on a chart. */
export const NOTABLE_MM = 0.5;

/** As exact as an estimate deserves: to the litre when there are few, then to the nearest 5 or 10. */
function roughly(litres: number): number {
  const step = litres < 20 ? 1 : litres < 100 ? 5 : 10;
  return Math.max(1, Math.round(litres / step) * step);
}

/** 'about 40 litres' */
export const aboutLitres = (litres: number): string => `about ${plural(roughly(litres), 'litre')}`;

/** '3 minutes with the hose' */
const minutesWords = (minutes: number, method: WateringMethod): string =>
  `${plural(minutes, 'minute')} ${method === 'drip' ? 'of the drip line' : 'with the hose'}`;

/** What to pour, in what the user waters with: 'about 40 litres, or 4 cans'. */
export function amountWords(litres: number, defaults: Defaults): string {
  const { wateringMethod, canLitres, hoseLitresPerMin } = defaults;
  const minutes = Math.max(1, Math.round(litres / hoseLitresPerMin));
  return `${aboutLitres(litres)}, or ${
    wateringMethod === 'can'
      ? plural(cansFor(litres, canLitres), 'can')
      : minutesWords(minutes, wateringMethod)
  }`;
}

/**
 * What stands after the word for a state: "Water today *about 40 litres, or 4 cans*", "Water soon
 * *in about 3 days*", "Fine *for about 6 days*". Undefined when there is nothing to add.
 */
export function stateDetail(
  { state, daysUntilWater, needLitres }: Pick<BedWater, 'state' | 'daysUntilWater' | 'needLitres'>,
  defaults: Defaults,
): string | undefined {
  if (state === 'today') return amountWords(needLitres, defaults);
  if (state === 'wet' || daysUntilWater === null) return undefined;
  if (state === 'fine') return `for about ${plural(daysUntilWater, 'day')}`;
  return daysUntilWater <= 1 ? 'by tomorrow' : `in about ${daysUntilWater} days`;
}

/** What the forecast means for watering, or null when it changes nothing. */
export function adviceWords(advice: WateringAdvice, today: ISODate): string | null {
  const { action, rain, cannotWait, reasons } = advice;
  if (rain && action === 'hold-off') {
    const { mm, probPct } = rain;
    return `Hold off: about ${mm} mm of rain is expected ${rainWhen(rain, today)} (${Math.round(probPct)}% likely).`;
  }
  if (rain && action === 'maybe-rain') {
    const { mm, probPct } = rain;
    return `About ${mm} mm of rain is possible ${rainWhen(rain, today)} (${Math.round(probPct)}% likely). If it stays dry, water then.`;
  }
  if (cannotWait === 'dry') return 'Rain is on its way, but it’s too dry here to wait for it.';
  // Young plants never wait, so this is all that asks how likely the rain is.
  const isLikely = reasons.some((r) => r.kind === 'forecast-rain' && r.probPct >= LIKELY_PCT);
  if (cannotWait === 'young' && isLikely) {
    return 'Rain is on its way, but young plants can’t wait for it.';
  }
  return null;
}

function rainWhen({ from, to }: { from: ISODate; to: ISODate }, today: ISODate): string {
  const isOneDay = from === to;
  if (to === today) return 'later today';
  if (to === addDays(today, 1)) return isOneDay ? 'tomorrow' : 'by the end of tomorrow';
  return `${isOneDay ? 'on' : 'by'} ${formatDay(to)}`;
}

/** Why the bed is as it is, leaving out the rain ahead when `adviceWords` says how much and when. */
export function whyWords(
  { advice, reasons }: Pick<BedWater, 'reasons'> & { advice: WateringAdvice },
  names: ReasonNames = {},
): string {
  return describeReasons(
    advice.rain ? reasons.filter((r) => r.kind !== 'forecast-rain') : reasons,
    names,
  );
}

const leaveDry: Record<LeaveDry, string> = {
  sprouting: 'Best left dry until the shoots are up',
  ripening: 'Best left dry now, to ripen and store well',
};

/** Why a planting asks for no water, however dry it is. */
export const leaveDryWords = (why: LeaveDry): string => leaveDry[why];

/** What was poured, as the user put it: '4 cans, 40 litres', 'A good soak, about 40 litres'. */
export function wateringWords(
  { kind, litres, method }: Pick<WateringEvent, 'kind' | 'litres' | 'method'>,
  { wateringMethod, canLitres, hoseLitresPerMin }: Defaults,
): string {
  const exactly = plural(Math.round(litres), 'litre');
  switch (kind) {
    case 'soak':
      return `A good soak, ${aboutLitres(litres)}`;
    case 'light':
      return `A light watering, ${aboutLitres(litres)}`;
    case 'litres':
      return exactly;
    case 'cans': {
      const cans = howMany(litres, canLitres); // unless the user has another can by now
      return cans === null ? exactly : `${plural(cans, 'can')}, ${exactly}`;
    }
    case 'minutes': {
      // The flow is that of the user's hose or drip line, whichever they use now.
      const isItsFlow = method === (wateringMethod === 'drip' ? 'drip' : 'hose');
      const minutes = isItsFlow ? howMany(litres, hoseLitresPerMin) : null;
      const what = method === 'drip' ? 'The drip line' : 'The hose';
      return `${minutes === null ? what : minutesWords(minutes, method)}, ${aboutLitres(litres)}`;
    }
  }
}

/** A day of the balance in words: '3 mm of rain. Watered, about 40 litres. You found it dry.' */
export function dayWords(day: WaterDay): string {
  const { when, rainMm, rainSource, isCovered, forecast, wateredLitres, soilCheck } = day;
  const words: string[] = [];
  if (rainSource === 'filled') words.push('No weather data for this day');
  else if (isCovered) words.push('Under cover, so no rain');
  else if (when !== 'forecast') {
    if (rainMm >= NOTABLE_MM) {
      const where = rainSource === 'gauge' ? 'in your rain gauge' : 'of rain';
      words.push(`${Math.round(rainMm)} mm ${where}`);
    } else if (!forecast || forecast.rainMm < NOTABLE_MM) words.push('No rain');
  }
  if (forecast && forecast.rainMm >= NOTABLE_MM) {
    const { probPct } = forecast;
    const what = when === 'today' && rainMm >= NOTABLE_MM ? 'more rain' : 'of rain';
    const chance = probPct >= LIKELY_PCT ? 'likely' : 'possible';
    words.push(
      `About ${Math.round(forecast.rainMm)} mm ${what} ${chance} (${Math.round(probPct)}%)`,
    );
  } else if (when === 'forecast' && rainSource !== 'filled' && !isCovered) {
    words.push('No rain expected');
  }
  if (wateredLitres > 0) words.push(`Watered, ${aboutLitres(wateredLitres)}`);
  if (soilCheck) words.push(`You found it ${soilCheck}`);
  return words.map((w) => `${w}.`).join(' ');
}
