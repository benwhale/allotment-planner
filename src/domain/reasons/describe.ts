/**
 * Turns structured reasons into sentences. The one place that words them, so that the bed sheet,
 * Today, the Plan tab and suggestions all explain the same fact in the same way.
 */
import { cropsOf } from '../rotation/groups';
import type { Amendment, Cover, ISODate, MilestoneKey, Reason } from '../types';
import { formatDay, formatMonth } from './format';

/** Looks up what the user calls things. Anything missing is worded without its name. */
export interface ReasonNames {
  crop?: (cropId: string) => string | undefined;
  /** For `drift`, when the sentence stands on its own rather than beside the planting. */
  planting?: (plantingId: string) => string | undefined;
  tree?: (treeId: string) => string | undefined;
  area?: (areaId: string) => string | undefined;
  problem?: (problemId: string) => string | undefined;
  /** The crop's own words for a milestone, from `Crop.milestones`. */
  milestone?: (key: MilestoneKey) => string | undefined;
  /** The year being planned. Lets a rotation reason say whether the gap is long enough. */
  year?: number;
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
  'green-manure-dug-in': 'Green manure dug in',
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
  'tops-falling': 'Tops falling over',
  'dying-back': 'Leaves dying back',
  colouring: 'Fruit colouring',
  bolting: 'Bolting',
  'cropping-slowing': 'Picking slowing down',
};

/** What was seen: 'First flowers'. */
export const milestoneName = (key: MilestoneKey): string => milestones[key];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Whole numbers, with one decimal place only where a small amount needs it. */
const amount = (n: number) => (n < 1 ? Math.round(n * 10) / 10 : Math.round(n));
const degrees = (c: number) => `${Math.round(c) || 0} °C`.replace('-', '−');
/** Never rounds a reading up to a limit it has not reached. */
const degreesBelow = (c: number, limit: number) =>
  Math.round(c) < Math.floor(limit) ? degrees(c) : `${Math.floor(c * 10) / 10} °C`;
const inDays = (days: number) => (days <= 1 ? 'in the last day' : `in the last ${days} days`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The share is what roots take on top of the bed's own use, so it is not part of a whole. */
const rootsAdd = (whose: string, sharePct: number) =>
  `${whose}${whose.endsWith('s') ? "'" : "'s"} roots add about ${Math.round(sharePct)}% to what this bed uses`;
const on = (date: ISODate) => `on ${formatDay(date)}`;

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
        ? `Watered ${on(reason.date)}, less than a litre`
        : `Watered ${on(reason.date)}, about ${plural(amount(reason.litres), 'litre')}`;
    case 'forecast-rain':
      return `About ${amount(reason.mm)} mm of rain expected ${on(reason.date)} (${Math.round(reason.probPct)}% likely)`;
    case 'tree':
      return rootsAdd(names.tree?.(reason.treeId) ?? 'A nearby tree', reason.sharePct);
    case 'hedge':
      return rootsAdd(names.area?.(reason.areaId) ?? 'The hedge', reason.sharePct);
    case 'cover':
      return covers[reason.cover];
    case 'mulch':
      return 'Mulch is holding water in';
    case 'soil-check':
      return `You found it ${reason.state} ${on(reason.date)}`;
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
      if (gap === 0) return `${capital(crops)} already grew here in ${lastYear}`;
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
    case 'text':
      return reason.text;
  }
}

/** Several reasons as one line: "No rain in the last 9 days. Mulch is holding water in." */
export function describeReasons(reasons: readonly Reason[], names?: ReasonNames): string {
  return reasons
    .map((r) => describeReason(r, names).trim())
    .filter(Boolean)
    .map((s) => (/[.!?…]["'’”)]*$/.test(s) ? s : `${s}.`))
    .join(' ');
}
