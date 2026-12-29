/** Watering in plain words, so that the bed sheet, Today and the map all put it the same way. */
import { addDays } from '../dates';
import { capital, describeReasons, formatDay, listOf, plural, type ReasonNames } from '../reasons';
import type { ISODate, Plot, Structure, WateringEvent, WateringMethod } from '../types';
import type { WateringAdvice } from './advice';
import { howMany, minutesOf, unitsFor } from './amounts';
import type { BedWater, PlantingWater, WaterDay } from './bed-water';
import { HARDY_SPARE } from './column';
import type { LeaveDry } from './crop-demand';
import type { WaterPriority } from './priority';
import type { RoundPlan, Stop } from './round';
import { LIKELY_PCT } from './timeline';

type Defaults = Plot['defaults'];

/** Less rain than this in a day is not worth a word, or a bar on a chart. */
export const NOTABLE_MM = 0.5;

/** As exact as an estimate deserves: to the litre when there are few, then to the nearest 5, 10 or 100. */
export function roughly(litres: number): number {
  const step = litres < 20 ? 1 : litres < 100 ? 5 : litres < 1000 ? 10 : 100;
  return Math.max(1, Math.round(litres / step) * step);
}

/** The same as a figure: '1,100' */
export const roughFigure = (litres: number): string => roughly(litres).toLocaleString('en-GB');

/** 'about 40 litres' */
export const aboutLitres = (litres: number): string => `about ${plural(roughly(litres), 'litre')}`;

/** '3 minutes with the hose' */
const minutesWords = (minutes: number, method: WateringMethod): string =>
  `${plural(minutes, 'minute')} ${method === 'drip' ? 'of the drip line' : 'with the hose'}`;

/** What to pour, in what the user waters with: 'about 40 litres, or 4 cans'. */
export function amountWords(litres: number, defaults: Defaults): string {
  return `${aboutLitres(litres)}, or ${unitsWords(Math.max(1, unitsFor(litres, defaults)), defaults)}`;
}

/** So many cans, or minutes, in full: '4 cans', '3 minutes with the hose' */
const unitsWords = (units: number, { wateringMethod }: Defaults): string =>
  wateringMethod === 'can' ? plural(units, 'can') : minutesWords(units, wateringMethod);

/**
 * What several beds ask for together: '86 cans in all, about 820 litres. The 26 that matter most
 * come first.'
 */
export function roundWords(
  { units, litres, urgentUnits: urgent }: Pick<RoundPlan, 'units' | 'litres' | 'urgentUnits'>,
  defaults: Defaults,
  /** Whether anything was watered today, and whether all that could not wait has had its soak. */
  { isUnderWay = false, isServed = false } = {},
): string {
  const cans = unitsWords(units, defaults);
  const all = isUnderWay
    ? `The rest would take ${cans}, ${aboutLitres(litres)}.`
    : `${cans} in all, ${aboutLitres(litres)}.`;
  if (urgent === 0) return isServed ? `What matters most has had its water. ${all}` : all;
  if (urgent >= units) return all;
  const most =
    urgent === 1 ? 'The one that matters most comes' : `The ${urgent} that matter most come`;
  return `${all} ${most} first.`;
}

/** Less of its ground than this to pour on is worth a word. */
const NEARLY_ALL_OVER = 0.75;

/**
 * Where to pour while the plants are small, because the litres are for the ground round them, and
 * not for all of the bed. A drip line does that by itself.
 */
export function whereWords(
  plantings: readonly Pick<PlantingWater, 'wetted'>[],
  { wateringMethod }: Defaults,
): string | null {
  const areSmall = plantings.some(({ wetted }) => wetted < NEARLY_ALL_OVER);
  return areSmall && wateringMethod !== 'drip'
    ? 'Water close to the plants, not all over the bed.'
    : null;
}

/** The same for a round, said once, with the names of the beds unless it goes for all of them. */
export function roundWhereWords<OneStop extends Pick<Stop, 'plantings'>>(
  stops: readonly OneStop[],
  namesOf: (stops: readonly OneStop[]) => string,
  defaults: Defaults,
): string | null {
  const where = whereWords(
    stops.flatMap(({ plantings }) => plantings),
    defaults,
  );
  const some = stops.filter(({ plantings }) => whereWords(plantings, defaults));
  if (!where || some.length === stops.length) return where;
  return `${namesOf(some)}: ${where.charAt(0).toLowerCase()}${where.slice(1)}`;
}

/**
 * What stands after the word for a state: "Water today *about 40 litres, or 4 cans*", "Water soon
 * *in about 3 days*", "Fine *for about 6 days*", or "Dry *can wait for rain*" in a bed of which
 * `canWaitForRain` says so. Undefined when there is nothing to add.
 */
export function stateDetail(
  { state, daysUntilWater, needLitres }: Pick<BedWater, 'state' | 'daysUntilWater' | 'needLitres'>,
  defaults: Defaults,
  canWait = false,
): string | undefined {
  if (canWait && (state === 'soon' || state === 'today')) return 'can wait for rain';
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

/** The same for a round of several beds, said once. */
export function roundAdviceWords(
  beds: readonly { advice: WateringAdvice }[],
  today: ISODate,
): string | null {
  const words = new Set(beds.map(({ advice }) => adviceWords(advice, today)));
  if (words.size < 2) return [...words][0] ?? null;
  return 'Rain is on its way, but these can’t wait for it.';
}

/** 'tomorrow', 'on Thu 18 Jun', 'by the end of tomorrow' */
export function rainWhen({ from, to }: { from: ISODate; to: ISODate }, today: ISODate): string {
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

/** From here on the scale of `dryness`, a crop that can do without is past the easy water. */
const PAST_EASY = 1 / (1 + HARDY_SPARE);
/** Fewer days than this until it wants water are not a good while. */
const GOOD_WHILE_DAYS = 8;

/**
 * Why a bed is Fine although it has not rained for weeks, or somebody found it dry: 'Onions can do
 * without for a good while.' Null where there is nothing to wonder at.
 */
export function patientWords(
  { state, plantings }: Pick<BedWater, 'state' | 'plantings'>,
  cropsOf: NonNullable<ReasonNames['crops']>,
): string | null {
  if (state !== 'fine') return null;
  const isLong = (days: number | null) => days === null || days >= GOOD_WHILE_DAYS;
  const names = plantings
    .filter((p) => p.priority.rank === 'last' && !p.leaveDry && p.dryness >= PAST_EASY)
    .filter((p) => isLong(p.daysUntilWater))
    .flatMap(({ cropId }) => cropsOf(cropId) ?? []);
  if (names.length === 0) return null;
  return `${capital(listOf([...new Set(names)], 'and'))} can do without for a good while.`;
}

const because: Record<NonNullable<WaterPriority['because']>, string> = {
  sown: 'newly sown',
  planted: 'newly planted',
  bolts: 'quick to run to seed when dry',
  spoils: 'quick to spoil when dry',
  thirsty: 'thirsty all summer',
  heads: 'making heads',
  pods: 'in flower or in pod',
  fruit: 'in flower or in fruit',
  tubers: 'making tubers',
  cobs: 'making cobs',
  steady: 'a thirsty crop',
};

/** Why a crop comes first when water is short, to stand behind its name. */
export const priorityWords = (why: keyof typeof because): string => because[why];

/**
 * What a crop in a bed of several wants, and whether to start with it: 'About 30 litres, or 3 cans.
 * Water it first: making tubers.' Undefined when there is nothing to say.
 */
export function growingWords(
  planting: PlantingWater,
  neighbours: readonly PlantingWater[],
  defaults: Defaults,
  canWait = false,
): string | undefined {
  const { state, leaveDry, needLitres, priority, turn } = planting;
  if (leaveDry) return leaveDryWords(leaveDry);
  const detail = stateDetail(planting, defaults, canWait);
  const isFirst =
    !canWait &&
    turn === 0 &&
    needLitres > 0 &&
    (state === 'soon' || state === 'today') &&
    neighbours.some((other) => other.needLitres > 0 && other.turn > 0);
  if (!isFirst || !priority.because) return detail && capital(detail);
  const first = `Water it first: ${because[priority.because]}.`;
  return detail ? `${capital(detail)}. ${first}` : first;
}

/** More crops than this are counted and not named, when there is nothing to say about them. */
const NAMED_CROPS = 4;

/**
 * Whom the water is for: 'Courgettes, newly planted. Then beetroot and chard.' The plantings come in
 * the order of their turns.
 */
export function forWhom(
  plantings: readonly Pick<PlantingWater, 'cropId' | 'priority'>[],
  cropsOf: NonNullable<ReasonNames['crops']>,
): string {
  const crops = new Map<WaterPriority['because'], Set<string>>();
  for (const { cropId, priority } of plantings) {
    const name = cropsOf(cropId);
    if (name) crops.set(priority.because, (crops.get(priority.because) ?? new Set()).add(name));
  }
  const said = new Set<string>();
  const list = (names: ReadonlySet<string>, most = names.size) => {
    // Of two sowings, one may come before the other.
    const words = [...names].map((name) => (said.has(name) ? `the other ${name}` : name));
    for (const name of names) said.add(name);
    if (words.length <= most) return listOf(words, 'and');
    return listOf([...words.slice(0, most - 1), `${words.length - most + 1} more`], 'and');
  };
  const sentences = [...crops].flatMap(([why, names]) =>
    why ? [`${list(names)}, ${because[why]}`] : [],
  );
  const others = crops.get(null);
  if (others) sentences.push(`${sentences.length > 0 ? 'then ' : ''}${list(others, NAMED_CROPS)}`);
  return sentences.map((words) => `${capital(words)}.`).join(' ');
}

const leaveDry: Record<LeaveDry, string> = {
  sprouting: 'Best left dry until the shoots are up',
  ripening: 'Best left dry now, to ripen and store well',
  over: 'Its season is over, so it needs no more water',
};

/** Why a planting asks for no water, however dry it is. */
export const leaveDryWords = (why: LeaveDry): string => leaveDry[why];

/** A structure in a sentence: 'the shed', 'the water butt', or the name that somebody gave it. */
export function inWords({ name, kind }: Pick<Structure, 'name' | 'kind'>): string {
  const plain = name.trim().toLowerCase();
  return plain.replaceAll(' ', '') === kind ? `the ${plain}` : name;
}

/** Behind what was poured: ' from the water butt'. The tap goes without saying. */
export const fromButt = (butt: Pick<Structure, 'name'> | undefined): string =>
  butt ? ` from ${inWords({ name: butt.name, kind: 'waterbutt' })}` : '';

/**
 * What was poured, as the user put it: '4 cans, 40 litres', 'A good soak, about 40 litres from the
 * water butt'.
 */
export function wateringWords(
  event: Pick<WateringEvent, 'kind' | 'litres' | 'method'>,
  defaults: Defaults,
  /** The butt that it came from. */
  butt?: Pick<Structure, 'name'>,
): string {
  return `${pouredWith(event, defaults)}${fromButt(butt)}`;
}

function pouredWith(
  { kind, litres, method }: Pick<WateringEvent, 'kind' | 'litres' | 'method'>,
  defaults: Defaults,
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
      const cans = howMany(litres, defaults.canLitres); // unless the user has another can by now
      return cans === null ? exactly : `${plural(cans, 'can')}, ${exactly}`;
    }
    case 'minutes': {
      const minutes = minutesOf({ litres, method }, defaults);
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
