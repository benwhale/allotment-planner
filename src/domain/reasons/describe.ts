/**
 * Turns structured reasons into sentences. The one place that words them, so that the bed sheet,
 * Today, the Plan tab and suggestions all explain the same fact in the same way.
 */
import { daysBetween, yearOf } from '../dates';
import { LEAST_SUN, sunLevel } from '../influences/sun-hours';
import { aboutHours } from '../influences/sun-words';
import { cropsOf } from '../rotation/groups';
import { withYear } from '../schedule/start';
import type { Amendment, Cover, ISODate, MilestoneKey, Reason, SeedUnit } from '../types';
import { formatAbout, formatDay, formatMonth, formatRelative, plural } from './format';

/** Looks up what the user calls things. Anything missing is worded without its name. */
export interface ReasonNames {
  crop?: (cropId: string) => string | undefined;
  /** As many of them, in the middle of a sentence: 'parsnips', 'Brussels sprouts'. */
  crops?: (cropId: string) => string | undefined;
  /** For `drift`, when the sentence stands on its own rather than beside the planting. */
  planting?: (plantingId: string) => string | undefined;
  tree?: (treeId: string) => string | undefined;
  area?: (areaId: string) => string | undefined;
  structure?: (structureId: string) => string | undefined;
  problem?: (problemId: string) => string | undefined;
  /** What a packet holds: 'Leek seed', 'Onion sets', 'Seed potatoes'. */
  stock?: (cropId: string, unit: SeedUnit) => string | undefined;
  /** The crop's own words for a milestone, from `Crop.milestones`. */
  milestone?: (key: MilestoneKey) => string | undefined;
  /** The year being planned. Lets a rotation reason say whether the gap is long enough. */
  year?: number;
  /**
   * Lets a watering, a soil check or rain to come be 'yesterday', 'today' or 'tomorrow', and a month
   * that is not far off go without its year.
   */
  today?: ISODate;
}

const covers: Record<Cover, string> = {
  open: 'Not covered',
  fleece: 'Covered with fleece, which lets rain through',
  mesh: 'Covered with mesh, which lets rain through',
  cloche: 'Under a cloche, so no rain reaches it',
  coldframe: 'In a cold frame, so no rain reaches it',
  polytunnel: 'In a polytunnel, so no rain reaches it',
  greenhouse: 'In a greenhouse, so no rain reaches it',
};

const amendments: Record<Amendment['kind'], string> = {
  manure: 'Manured',
  compost: 'Composted',
  leafmould: 'Leaf mould added',
  lime: 'Limed',
  fertiliser: 'Fed',
  mulch: 'Mulched',
  'mulch-removed': 'Mulch removed',
  'green-manure-sown': 'Green manure sown',
  'green-manure-dug-in': 'Green manure cut down',
  dug: 'Dug',
  forked: 'Forked over',
  weeded: 'Weeded',
  covered: 'Covered',
  uncovered: 'Uncovered',
  'ph-test': 'pH tested',
};

/** What was done to a bed, in the past tense: 'Manured'. */
export const amendmentName = (kind: Amendment['kind']): string => amendments[kind];

const milestones: Record<MilestoneKey, string> = {
  'bud-burst': 'Buds opening',
  germinated: 'Seedlings up',
  'true-leaves': 'First true leaves',
  established: 'Growing away',
  'first-flower': 'First flowers',
  'full-flower': 'In full flower',
  'fruit-set': 'Fruit set',
  'pods-filling': 'Pods filling',
  bulbing: 'Bulbs swelling',
  heading: 'Heads forming',
  tasselling: 'Tassels out',
  silking: 'Silks showing',
  'tops-falling': 'Tops falling over',
  'dying-back': 'Leaves dying back',
  colouring: 'Fruit colouring',
  bolting: 'Bolting',
  'cropping-slowing': 'Picking slowing down',
};

/** What was seen: 'First flowers'. */
export const milestoneName = (key: MilestoneKey): string => milestones[key];

const stocks: Record<SeedUnit, string> = {
  seeds: 'Seed like this',
  g: 'Seed like this',
  sets: 'Sets',
  tubers: 'Tubers',
  cloves: 'Cloves',
  plants: 'Plants',
};

const tall: Record<ReasonOf<'tall-crop'>['effect'], string> = {
  clear: 'Tall, and it shades no other bed here',
  shades: 'Tall, and it takes some sun from the bed behind it',
  windy: 'Tall, and this bed stands in the wind',
};

const isSeed = (unit: SeedUnit) => unit === 'seeds' || unit === 'g';

/** '40 seeds', '1 set', '5 g' */
const counted = (count: number, unit: SeedUnit) =>
  unit === 'g' ? `${amount(count)} g` : plural(Math.round(count), unit.slice(0, -1));

/** Whole numbers, with one decimal place only where a small amount needs it. */
const amount = (n: number) => (n < 1 ? Math.round(n * 10) / 10 : Math.round(n));
const degrees = (c: number) => `${Math.round(c) || 0} °C`.replace('-', '−');
/** Never rounds a reading up to a limit it has not reached. */
const degreesBelow = (c: number, limit: number) =>
  Math.round(c) < Math.floor(limit) ? degrees(c) : `${Math.floor(c * 10) / 10} °C`;
const inDays = (days: number) => (days <= 1 ? 'in the last day' : `in the last ${days} days`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const on = (date: ISODate, today?: ISODate) => {
  const isNear = today !== undefined && Math.abs(daysBetween(today, date)) <= 1;
  return isNear ? formatRelative(date, today) : `on ${formatDay(date)}`;
};

/** 'mid Mar', or 'mid Mar 2028' where the month alone could be taken for another one. */
const about = (date: ISODate, today?: ISODate) =>
  today ? withYear(formatAbout(date), date, today) : `${formatAbout(date)} ${yearOf(date)}`;

/** One reason as a sentence, starting with a capital and without a full stop. */
export function describeReason(reason: Reason, names: ReasonNames = {}): string {
  switch (reason.kind) {
    case 'rain':
      return amount(reason.mm) === 0
        ? `No rain ${inDays(reason.days)}`
        : `${amount(reason.mm)} mm of rain ${inDays(reason.days)}`;
    case 'et':
      return `About ${amount(reason.mm)} mm used by sun, wind and plants ${inDays(reason.days)}`;
    case 'watered':
      return amount(reason.litres) === 0
        ? `Watered ${on(reason.date, names.today)}, less than a litre`
        : `Watered ${on(reason.date, names.today)}, about ${plural(amount(reason.litres), 'litre')}`;
    case 'forecast-rain':
      return `About ${amount(reason.mm)} mm of rain expected ${on(reason.date, names.today)} (${Math.round(reason.probPct)}% likely)`;
    case 'tree':
      return `${names.tree?.(reason.treeId) ?? 'A nearby tree'} takes about ${Math.round(reason.sharePct)}% of the water`;
    case 'hedge':
      return `${names.area?.(reason.areaId) ?? 'The hedge'} takes about ${Math.round(reason.sharePct)}% of the water`;
    case 'cover':
      return covers[reason.cover];
    case 'mulch':
      return 'Mulch is holding water in';
    case 'soil-check':
      return `You found it ${reason.state} ${on(reason.date, names.today)}`;
    case 'critical-stage': {
      const what = [names.crop?.(reason.cropId), reason.stage].filter(Boolean).join(', ');
      return `Steady water matters most now (${what})`;
    }
    case 'model-reset':
      return 'This estimate restarted after a long gap, so check the soil to set it right';
    case 'rotation': {
      const { lastYear, minGapYears } = reason;
      const crops = cropsOf(reason.group);
      const gap = names.year === undefined ? undefined : names.year - lastYear;
      if (gap === 0) {
        // They are only planned there so far.
        const isToCome = names.today !== undefined && lastYear > yearOf(names.today);
        const grew = isToCome ? 'would already have grown' : 'already grew';
        return `${capital(crops)} ${grew} here in ${lastYear}`;
      }
      if (gap !== undefined && gap >= minGapYears) return `${plural(gap, 'year')} since ${crops}`;
      const last = `${capital(crops)} last grew here in ${lastYear}`;
      return minGapYears < 2
        ? last
        : `${last}. Leave ${plural(minGapYears - 1, 'year')} in between`;
    }
    case 'soil-disease':
      return `${names.problem?.(reason.problemId) ?? 'A soil disease'} was found here and can stay in the soil until ${reason.untilYear}`;
    case 'amendment':
      return `${amendments[reason.amendment]} in ${formatMonth(reason.date)}`;
    case 'season':
      return reason.note;
    case 'soil-temp':
      return reason.c < reason.needC
        ? `Soil is ${degreesBelow(reason.c, reason.needC)} and needs to be at least ${Math.round(reason.needC * 10) / 10} °C`
        : `Soil is warm enough at ${degrees(reason.c)}`;
    case 'frost-risk':
      return reason.tMinC <= 0
        ? `Frost risk ${on(reason.date)}, down to ${degrees(reason.tMinC)}`
        : `Ground frost risk ${on(reason.date)}, with the air down to about ${degrees(reason.tMinC)}`;
    case 'observation':
      return `${names.milestone?.(reason.milestone) ?? milestones[reason.milestone]}, seen ${on(reason.date)}`;
    case 'height':
      return `${Math.round(reason.cm)} cm tall ${on(reason.date)}, about ${Math.round(reason.expectedCm)} cm expected`;
    case 'thermal-time':
      return reason.pct >= 100
        ? 'Has had all the warmth it needs'
        : `Has had about ${Math.round(reason.pct)}% of the warmth it needs`;
    case 'drift': {
      const days = Math.round(reason.days);
      const who = names.planting?.(reason.plantingId);
      const how =
        days === 0
          ? 'on time'
          : `about ${plural(Math.abs(days), 'day')} ${days > 0 ? 'late' : 'early'}`;
      return who ? `${who}: running ${how}` : `Running ${how}`;
    }
    case 'harvest-rate': {
      const trend = { rising: 'picking up', steady: 'steady', falling: 'slowing down' }[
        reason.trend
      ];
      return `Last picked ${on(reason.lastDate)}, and the crop is ${trend}`;
    }
    case 'sharing':
      return describeSharing(reason, names.crops?.(reason.cropId) ?? 'main crop');
    case 'seed-age': {
      const { ageYears, general } = reason;
      const [short, typical] = reason.keepsYears;
      const what = general ? 'Most seed' : (names.stock?.(reason.cropId, 'seeds') ?? stocks.seeds);
      const years = `${short < typical ? `${short} to ` : ''}${plural(typical, 'year')}`;
      const keeps = typical <= 1 ? 'rarely keeps beyond a year' : `keeps about ${years}`;
      if (ageYears === undefined) return `${what} ${keeps}, and there is no year on this packet`;
      if (ageYears <= 0) return `${what} ${keeps}, and this is new`;
      const age = ageYears === 1 ? 'a year' : plural(ageYears, 'year');
      return `${what} ${keeps}, and this will be ${age} old at its next sowing`;
    }
    case 'seed-season': {
      const what = names.stock?.(reason.cropId, reason.unit) ?? stocks[reason.unit];
      if (reason.over) return `${what} do not keep until the next planting season`;
      const keep = `${what} keep for one planting season`;
      if (reason.plantBy) return `${keep}, so plant them by ${formatDay(reason.plantBy)}`;
      return reason.over === undefined ? `${keep}, and there is no year on this packet` : keep;
    }
    case 'seed-sow-by': {
      const month = formatMonth(reason.date);
      if (reason.when === 'past') return `Its sow-by date was in ${month}`;
      const then = reason.when === 'soon' ? ', which is before it can next be sown' : '';
      return `The packet says to sow it by ${month}${then}`;
    }
    case 'seed-stock': {
      const { left, unit } = reason;
      if (left === 'empty' || left === 0) return 'None left';
      if (typeof left === 'number') return `About ${counted(left, unit)} left`;
      return { full: 'The packet is full', most: 'Most of it left', some: 'Only some left' }[left];
    }
    case 'seed-need':
      if (reason.count !== undefined) {
        const need = `Your plan needs about ${counted(reason.count, reason.unit)}`;
        return reason.inBox ? need : `${need}, and there are none in the box`;
      }
      if (!reason.inBox) return 'In your plan, and not in the box';
      return `${plural(reason.sowings, isSeed(reason.unit) ? 'sowing' : 'planting')} planned from it`;
    case 'seed-test':
      return `You found it still fine ${on(reason.date, names.today)}`;
    case 'rotation-clear':
      return describeClear(reason, names.year);
    case 'no-history':
      return 'Nobody noted what grew here before';
    case 'follows':
      return `Does well after ${names.crops?.(reason.cropId) ?? 'what was here before'}`;
    case 'family-together':
      return `Together with ${cropsOf(reason.group)}`;
    case 'spreads': {
      const problem = names.problem?.(reason.problemId) ?? 'Disease';
      return `${capital(problem)} can spread between it and ${names.crops?.(reason.cropId) ?? 'what stands beside it'}`;
    }
    case 'sun':
      return describeSun(reason);
    case 'near-water':
      return `Thirsty, and close to ${names.structure?.(reason.structureId) ?? 'water'}`;
    case 'tall-crop':
      return tall[reason.effect];
    case 'taken': {
      const until = reason.until ? ` until about ${about(reason.until, names.today)}` : '';
      const crops = names.crops?.(reason.cropId);
      return `Taken by ${crops ? `the ${crops}` : 'something else'}${until}`;
    }
    case 'no-room':
      return `No bed has room for it from about ${about(reason.from, names.today)} to ${about(reason.until, names.today)}`;
    case 'text':
      return reason.text;
  }
}

/** That its family is not on record in a bed, and how far back that goes. */
function describeClear({ group, since }: ReasonOf<'rotation-clear'>, year?: number): string {
  const isLastYear = since + 1 === year;
  const where = isLastYear ? `here in ${since}` : `on record here, back to ${since}`;
  const crops = cropsOf(group);
  // Some crops have no family in the rotation, and only their own kind counts.
  if (crops === cropsOf('flexible')) return `Not ${isLastYear ? 'grown ' : ''}${where}`;
  if (crops.startsWith('the ')) return `Nothing from ${crops} ${where}`;
  return `No ${crops.replace(' and ', ' or ')} ${where}`;
}

function describeSun({ hours, need }: ReasonOf<'sun'>): string {
  const level = sunLevel(hours);
  if (need === 'full' && level === 'full')
    return `Full sun, ${aboutHours(hours)} on a clear day in June`;
  const isEnough = need === 'part' && level !== 'shade';
  const verdict = isEnough ? 'which is enough for it' : `and it likes ${LEAST_SUN[need]} or more`;
  return `${capital(aboutHours(hours))} of sun on a clear day in June, ${verdict}`;
}

/** 'They' are the plants of the crop that goes among the others. */
function describeSharing(
  { fact, date, cm }: Extract<Reason, { kind: 'sharing' }>,
  host: string,
): string {
  const day = date && formatAbout(date);
  const fromDay = day ? ` from about ${day}` : '';
  // The host can be one plant or many ('sweetcorn', 'parsnips'), so no verb goes by it.
  switch (fact) {
    case 'climbs':
      return `They climb the ${host}, so they need no canes`;
    case 'covers':
      return `Their leaves cover the soil below the ${host}, which keeps it moist and the weeds down`;
    case 'undersown':
      return `They cover the soil below the ${host}, and stay on after the harvest`;
    case 'in-time':
      return `Picked${day ? ` by about ${day},` : ''} before they are in the way of the ${host}`;
    case 'cooler':
      return `The ${host} will shade them in summer, which suits them`;
    case 'too-soon':
      return cm
        ? `Wait for the ${host} to be ${Math.round(cm)} cm tall${day ? `, about ${day}` : ''}`
        : `Give the ${host} a head start${day ? `, until about ${day}` : ''}`;
    case 'crowded':
      return `In the way of the ${host}${fromDay}`;
    case 'shaded':
      return `In the shade of the ${host}${fromDay}`;
    case 'swamps':
      return `They tend to swamp the ${host}`;
  }
}

type ReasonOf<K extends Reason['kind']> = Extract<Reason, { kind: K }>;
type Drinker = ReasonOf<'tree' | 'hedge'>;

/** Rain says little without what was used up over the same days. */
function rainAgainstUse(rain: ReasonOf<'rain'>, use: ReasonOf<'et'>): string {
  const fell = describeReason(rain);
  const used = amount(use.mm);
  if (used === 0) return fell;
  const joint = amount(rain.mm) === 0 ? ', and' : ', against';
  return `${fell}${joint} about ${used} mm used by sun, wind and plants`;
}

function allDrinkers(drinkers: readonly Drinker[], names: ReasonNames): string {
  const nameOf = (r: Drinker) =>
    r.kind === 'tree' ? names.tree?.(r.treeId) : names.area?.(r.areaId);
  const [first, second] = drinkers.map(nameOf);
  const others = drinkers.length - 1;
  const who =
    others === 1 && first && second && first !== second
      ? `${first} and ${second}`
      : first
        ? `${first} and ${plural(others, 'other')}`
        : 'Nearby trees and hedges';
  const sharePct = drinkers.reduce((sum, r) => sum + r.sharePct, 0);
  return `${who} take about ${Math.round(sharePct)}% of the water`;
}

/**
 * Several reasons as one line: "No rain in the last 9 days, and about 31 mm used by sun, wind and
 * plants. Mulch is holding water in." Facts that only mean something together share a sentence.
 */
export function describeReasons(reasons: readonly Reason[], names: ReasonNames = {}): string {
  const rain = reasons.find((r) => r.kind === 'rain');
  const use = rain && reasons.find((r) => r.kind === 'et' && r.days === rain.days);
  const drinkers = reasons.filter((r) => r.kind === 'tree' || r.kind === 'hedge');
  const told = new Set<Reason>([...(use ? [use] : []), ...drinkers.slice(1)]);
  return reasons
    .filter((r) => !told.has(r))
    .map((r) => {
      if (r === rain && use?.kind === 'et') return rainAgainstUse(rain, use);
      if (r === drinkers[0] && drinkers.length > 1) return allDrinkers(drinkers, names);
      return describeReason(r, names).trim();
    })
    .filter(Boolean)
    .map((s) => (/[.!?…]["'’”)]*$/.test(s) ? s : `${s}.`))
    .join(' ');
}
