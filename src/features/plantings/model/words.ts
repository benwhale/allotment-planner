/** Plantings in plain sentences. */
import { daysBetween } from '@/domain/dates';
import {
  aboutWords,
  dayWords,
  doneOnWords,
  forecastInShort,
  roughly,
  seasonWords,
  statusWords,
  windowWords,
} from '@/domain/forecast';
import { formatRange, monthName } from '@/domain/reasons/format';
import {
  cropCount,
  cropNoun,
  firstStage,
  harvestWords,
  isPerennial,
  STAGES,
  stageWords,
} from '@/domain/schedule';
import { gainWords } from '@/domain/sharing';
import type { Fit } from '@/domain/spacing';
import type { Bed, Crop, HarvestForecast, ISODate, StageKey } from '@/domain/types';
import { formatLength, type LengthUnit, plural } from '@/ui/format';
import type { byPhase, Grown } from './grown';
import type { Follower } from './guests';
import type { Among, Sharers } from './mix';
import {
  isSpacedByWarmth,
  type Neighbour,
  type Proposal,
  type Sowing,
  startedStage,
} from './propose';
import { type StandingTree, treeNoun } from './trees';

export { onWords, type Progress, progressOf } from '@/domain/forecast';
export { aboutWords, dayWords, doneOnWords, monthName, statusWords, windowWords };

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** For what follows a comma or a colon. */
export const uncapital = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** 'leeks', 'leeks and lettuce', 'leeks, peas and lettuce'. */
export function listOf(words: readonly string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}

/** 'Start picking from about mid Aug.', or nothing for a tree that is not picked. */
export function treeWords(
  { crop, season }: StandingTree,
  today: ISODate,
  forecast?: HarvestForecast,
): string {
  if (!crop || !season) return '';
  return forecast ? forecastInShort(forecast, crop, today) : seasonWords(season, crop, today);
}

/** How many crops are named before the rest are only counted. */
const NAMED = 3;

/** A bed in a line, with its trees: 'Growing leeks and apples. Garlic comes next, in October.' */
export function peekWords(
  { now, next }: Pick<ReturnType<typeof byPhase>, 'now' | 'next'>,
  trees: readonly StandingTree[] = [],
): string {
  const growing = [...new Set([...now.map((g) => cropNoun(g.crop)), ...trees.map(treeNoun)])];
  const named =
    growing.length > NAMED + 1
      ? [...growing.slice(0, NAMED), `${growing.length - NAMED} more`]
      : growing;
  const first = next.find((g) => g.ground?.from);
  const start = growing.length > 0 ? `Growing ${listOf(named)}.` : 'Nothing growing.';
  if (!first?.ground?.from) return start;
  const noun = cropLabel(first.crop);
  const comes = noun.toLowerCase().endsWith('s') ? 'come' : 'comes';
  return `${start} ${noun} ${comes} next, in ${monthName(first.ground.from)}.`;
}

/** What a crop is waiting for: 'the first early potatoes and the peas'. */
export const nounsOf = (neighbours: readonly Pick<Neighbour, 'noun'>[]): string =>
  listOf([...new Set(neighbours.map((n) => `the ${n.noun}`))]);

// ── A proposal ───────────────────────────────────────────────────────────────

/** '80 leeks. Sow indoors from 13 to 27 Feb, and lift from about mid Nov.' */
export function proposalWords(proposal: Proposal, today: ISODate): string {
  const { crop, wish, sowings } = proposal;
  const [first] = sowings;
  const root = first && STAGES.find((stage) => first.plan[stage]);
  const start = root && first.plan[root];
  const amount = capital(amountWords(proposal));
  if (!start) return `${amount}.`;

  const words = (stage: StageKey) => stageWords(stage, crop, wish.method);
  const { harvest } = first;
  const ready = (harvest ?? first.plan.clear)?.from;
  const job = harvest ? harvestWords(crop).verb : words('clear').todo;

  if (wish.started) {
    const { as, date, isRough } = wish.started;
    const done = words(startedStage(wish.method, as)).done.toLowerCase();
    const since = `${amount}, ${done} ${isRough ? roughly(date, today) : dayWords(date, today)}.`;
    if (!ready) return since;
    if (harvest && isPerennial(crop)) return `${since} ${seasonWords(harvest, crop, today)}`;
    if (!harvest) return `${since} ${job} from ${roughly(ready, today)}.`;
    return ready <= today
      ? `${since} Should be ready to ${job.toLowerCase()} by now.`
      : `${since} Ready to ${job.toLowerCase()} from ${roughly(ready, today)}.`;
  }

  if (sowings.length > 1) {
    const every = plural(wish.repeat?.everyDays ?? 0, 'day');
    const from = formatRange({ from: start.from, to: start.from });
    const last = sowings.at(-1) as Sowing;
    const until = (last.harvest ?? last.plan.clear)?.to;
    const season =
      ready && until ? ` ${job} from ${roughly(ready, today)} to ${aboutWords(until, today)}.` : '';
    // Their pickings are that far apart then, and the sowings are not.
    return isSpacedByWarmth(sowings)
      ? `${amount} from ${from}, to be ready every ${every}.${season}`
      : `${amount}, every ${every} from ${from}.${season}`;
  }

  const then = ready ? `, and ${job.toLowerCase()} from ${roughly(ready, today)}` : '';
  return `${amount}. ${firstJob(proposal, today)}${then}.`;
}

/** Why repeat sowings are not evenly spaced, where the warmth of the plot says when they are ready. */
export function sowingGapWords({
  wish,
  sowings,
}: {
  wish: Pick<Proposal['wish'], 'method'>;
  sowings: readonly Pick<Sowing, 'plan'>[];
}): string {
  const days = sowings.flatMap(({ plan }) => plan[firstStage(wish.method)]?.from ?? []);
  const gaps = days.slice(1).map((day, i) => daysBetween(days[i] as ISODate, day));
  const apart = `Start them ${listOf(gaps.map(String))} ${gaps.at(-1) === 1 ? 'day' : 'days'} apart.`;
  return `${apart} A crop grows more slowly in the cold, so evenly spaced sowings would not be ready evenly.`;
}

/** 'Sow indoors from 13 to 27 Feb', or 'Sow indoors now' */
function firstJob({ crop, wish, sowings }: Proposal, today: ISODate): string {
  const plan = sowings[0]?.plan ?? {};
  const root = STAGES.find((stage) => plan[stage]);
  const start = root && plan[root];
  if (!start) return '';
  const { todo } = stageWords(root, crop, wish.method);
  if (start.from <= today && today <= start.to) return `${todo} now`;
  return `${todo} ${start.from === start.to ? '' : 'from '}${windowWords(root, start, today)}`;
}

/**
 * A crop that could go in among others, beside its name: '18 plants. Sow outdoors from 10 to 26 Jun.
 * They climb the sweetcorn, so they need no canes.'
 */
export function guestWords(proposal: Proposal, today: ISODate): string {
  if (proposal.sowings[0]?.fit.tight) return 'There is no room left for them.';
  return [partWords(proposal, today), whyWords(proposal)].filter(Boolean).join(' ');
}

/** What speaks for growing it among others. Empty when nobody knows of anything. */
const whyWords = ({ crop, wish: { among }, company }: Proposal): string =>
  among ? gainWords(crop, among[0].crop, company) : '';

/** What it means that a crop shares its ground. */
export const sharedWords = (proposal: Proposal): string =>
  proposal.wish.around
    ? `They grow among the ${cropNoun(proposal.crop)} from then on.`
    : whyWords(proposal) || 'Set out round its plants, on the same ground.';

/**
 * What a crop would come to if it shared its ground, and what speaks against that: '21 plants. Sow
 * indoors 1 to 14 May. The winter squashes grow among them. Winter squashes: too soon for the
 * sweetcorn.'
 */
export function offerWords(
  offer: Proposal,
  today: ISODate,
  doubts: readonly string[] = [],
): string {
  const { around } = offer.wish;
  const words = around
    ? `${partWords(offer, today)} The ${namesOf(around)} grow among them.`
    : guestWords(offer, today);
  return [words, ...doubts].join(' ');
}

/** 'Winter squashes: too soon for the sweetcorn.' */
export const doubtWords = ({ crop }: Pick<Grown, 'crop'>, what: string): string =>
  `${cropLabel(crop)}: ${uncapital(what)}.`;

/** When there are not places for all of them: 'Room for 21 of the 30' */
export const placesWords = (places: number, plants: number): string =>
  `Room for ${places} of the ${plants}`;

/** What each of them comes to: '18 plants. Sow outdoors from 10 to 26 Jun.' */
function partWords(proposal: Proposal, today: ISODate): string {
  return `${plantsWords(proposal.sowings[0]?.fit)}${firstJob(proposal, today)}.`;
}

/**
 * The same for a plan that goes along with another, or that this takes in, and what becomes of it
 * then: '21 of the 30 plants. Sow outdoors 10 to 26 Jun. It was planned for 15 to 25 May.'
 */
export function alongWords(
  { grown, fit, before, cutFrom }: Pick<Follower, 'grown' | 'fit' | 'before' | 'cutFrom'>,
  today: ISODate,
): string {
  const words = `${plantsWords(fit, cutFrom)}${statusWords(grown, today)}`;
  const { was } = putOff({ grown, before }) ?? {};
  return was ? `${words} It was planned for ${windowWords(was.stage, was.due, today)}.` : words;
}

/** What is to be done first for one that goes along or is taken in, if that is not when it was. */
export function putOff({ grown, before }: Pick<Follower, 'grown' | 'before'>) {
  const [now, was] = [grown, before].map(({ expectation }) => expectation.next);
  return now && was && now.due.from !== was.due.from ? { now, was } : undefined;
}

/** '18 plants. ' What is scattered is not counted. */
function plantsWords(fit: Fit | undefined, cutFrom?: number): string {
  if (!fit || fit.pattern === 'scatter') return '';
  return cutFrom ? `${fit.count} of the ${cutFrom} plants. ` : `${plural(fit.count, 'plant')}. `;
}

/** 'climbing French beans, winter squash and 3 more' */
export const cropsWords = (crops: readonly Crop[], most = 3): string => {
  const nouns = [...new Set(crops.map(cropNoun))];
  const more = nouns.length - most;
  return listOf(more > 1 ? [...nouns.slice(0, most), `${more} more`] : nouns);
};

/** '80 leeks' or '4 sowings of 12 beetroot plants' */
export function amountWords({ crop, sowings }: Pick<Proposal, 'crop' | 'sowings'>): string {
  const [first] = sowings;
  const isScattered = first?.fit.pattern === 'scatter';
  const plants = isScattered || !first ? cropNoun(crop) : cropCount(crop, first.fit.count);
  return sowings.length > 1 ? `${sowings.length} sowings of ${plants}` : plants;
}

/** Where a plan that is changed or moved comes from. One without a bed is as good as new. */
type Before = { bed: Pick<Bed, 'id'> | null } | undefined;

/**
 * '80 leeks planned in Bed 5', '80 leeks moved to Bed 5' or '80 leeks: plan changed'. With what is
 * planned among them: 'Sweetcorn and climbing French beans planned in Bed 5'. And with what is there
 * already: '21 sweetcorn planned in Bed 5, with the winter squashes'.
 */
export function doneWords(
  proposal: Pick<Proposal, 'crop' | 'sowings' | 'wish'>,
  bed: Pick<Bed, 'id' | 'name'>,
  before?: Before,
  companions: readonly Crop[] = [],
): string {
  const { crop, wish } = proposal;
  const isMix = companions.length > 0;
  const what = isMix ? cropLabels([crop, ...companions]) : capital(amountWords(proposal));
  if (before?.bed?.id === bed.id) return `${what}: plan changed`;
  const others = wish.around ? `, ${withWords(wish.around)}` : '';
  if (before) return `${what} moved to ${bed.name}${others}`;
  if (wish.among) return `${what} ${amongWords(wish.among)} in ${bed.name}`;
  return `${what} ${wish.started ? 'added to' : 'planned in'} ${bed.name}${others}`;
}

// ── How many ─────────────────────────────────────────────────────────────────

/** Gaps between plants are small, so they are in centimetres or inches whatever the plot is in. */
export const gapWords = (cm: number, unit: LengthUnit): string =>
  formatLength(cm, unit === 'ft' ? 'ft' : 'cm');

/**
 * '4 rows of 20, 15 cm apart with 30 cm between the rows'. Round the plants of another crop:
 * '2 rows of 12 between the sweetcorn, 25 cm apart'.
 */
export function fitWords(fit: Fit, unit: LengthUnit, host?: Crop): string {
  const { pattern, rows, positions, inRowCm, betweenRowCm, pathCm, count, capacity } = fit;
  if (pattern === 'scatter') return 'Scattered over the ground and raked in';
  if (pattern === 'beside') {
    const some = count < capacity ? `${count} of the ${capacity} plants` : 'each plant';
    return `One at the foot of ${some} that they climb`;
  }
  const between = host && `between the ${cropNoun(host)}`;
  const [ring] = fit.rings ?? [];
  if (ring) return ringWords(fit, gapWords(ring.acrossCm, unit));
  if (pattern === 'single' || positions.length === 1) return `One, ${between ?? 'in the middle'}`;
  const apart = gapWords(inRowCm, unit);
  if (between && pattern === 'gaps') return `In the gaps ${between}, about ${apart} apart`;
  const most = mostInRow(fit);
  const across = rows === 1 ? `One row of ${most}` : `${rows} rows of ${most}`;
  if (between) return `${across} ${between}, ${apart} apart`;
  const over = fit.trails ? ', with the shoots out over the paths' : '';
  if (rows === 1) return `${across}, ${apart} apart${over}`;
  if (pattern !== 'rows') return `${across}, ${apart} apart each way`;
  const wide = gapWords(betweenRowCm, unit);
  if (pathCm !== undefined && rows > 2) {
    const path = gapWords(pathCm, unit);
    return `${across} in pairs, ${apart} apart with ${wide} between two rows and ${path} between the pairs`;
  }
  return `${across}, ${apart} apart with ${wide} between the rows`;
}

/** '20', or 'up to 20' where not every row has as many. */
function mostInRow({ positions }: Fit): string {
  const inRow = new Map<number, number>();
  for (const { row } of positions) inRow.set(row, (inRow.get(row) ?? 0) + 1);
  const counts = [...inRow.values()];
  const most = Math.max(...counts);
  return counts.every((n) => n === most) ? `${most}` : `up to ${most}`;
}

/** '9 round a wigwam, 90 cm across' */
function ringWords(fit: Fit, across: string): string {
  const { rows, positions } = fit;
  const isOneEach = positions.length === rows;
  const what =
    rows === 1
      ? `${isOneEach ? 'One' : positions.length} round a wigwam`
      : `${rows} wigwams with ${isOneEach ? 'one' : mostInRow(fit)} round each`;
  return `${what}, ${across} across`;
}

/** 'Leeks' at the start of a label. */
export const cropLabel = (crop: Parameters<typeof cropNoun>[0]): string => capital(cropNoun(crop));

/** 'Sweetcorn, climbing French beans and winter squash' */
export const cropLabels = (crops: readonly Parameters<typeof cropNoun>[0][]): string =>
  capital(listOf([...new Set(crops.map(cropNoun))]));

/** 'among the sweetcorn' */
export const amongWords = ([host]: Among): string => `among the ${cropNoun(host.crop)}`;

/** 'with the climbing French beans and winter squashes', for what grows among a crop from now on */
export const withWords = (around: NonNullable<Sharers['around']>): string =>
  `with the ${namesOf(around)}`;

const namesOf = (some: readonly Pick<Grown, 'crop'>[]): string =>
  cropsWords(some.map(({ crop }) => crop));

/** With whom a crop shares its ground. Undefined for one that has it to itself. */
export const sharersWords = ({ among, around }: Sharers): string | undefined =>
  among ? amongWords(among) : around && withWords(around);

/** 'Climbing French beans and winter squash planned among the sweetcorn in Bed 5' */
export const guestsDoneWords = (
  guests: readonly Crop[],
  among: Among,
  bed: Pick<Bed, 'name'>,
): string => `${cropLabels(guests)} planned ${amongWords(among)} in ${bed.name}`;

/** For a plan that leaves the crop that it was to grow among. */
export const groundOfItsOwnWords = (host: Grown): string =>
  `They were to grow ${amongWords([host])}. Here they have ground of their own.`;

/** For a crop that was to share the ground of others at a time when those are not there, or hardly. */
export const notThereWords = ({ among, around = [] }: Sharers): string =>
  `They would not be there together with the ${namesOf(among?.slice(0, 1) ?? around)} for long enough, so they have ground of their own.`;

/** For what is in pots already when the crop that it is to grow among is put off. */
export const stayWords = (crops: readonly Crop[]): string =>
  `The ${cropsWords(crops, crops.length)} in pots cannot wait that long, so they stay where they are.`;

/** 'It is too late to start winter squashes and pumpkins there.' */
export const tooLateWords = (crops: readonly Crop[]): string =>
  `It is too late to start ${cropsWords(crops, crops.length)} there.`;

/** How many of these plantings have a note. The grow list has no place for one. */
export const notesOf = (plantings: readonly Pick<Grown, 'row'>[]): number =>
  plantings.filter(({ row }) => row.notes).length;

/** What is lost with a plan that leaves its bed, or undefined when that is nothing. */
export function lostWords(plan: readonly Pick<Grown, 'row'>[]): string | undefined {
  const notes = notesOf(plan);
  return notes === 0 ? undefined : `${notes > 1 ? 'Its notes are' : 'Its note is'} not kept.`;
}
