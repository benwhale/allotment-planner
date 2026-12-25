/** Plantings in plain sentences. */
import { daysBetween, yearOf } from '@/domain/dates';
import {
  formatAbout,
  formatDay,
  formatMonth,
  formatRange,
  monthName,
} from '@/domain/reasons/format';
import { isOnlyAYear } from '@/domain/rotation';
import {
  cropCount,
  cropNoun,
  harvestWords,
  isPerennial,
  methodOf,
  STAGES,
  seasonAhead,
  stageWords,
} from '@/domain/schedule';
import type { Fit } from '@/domain/spacing';
import type { Bed, Crop, DateWindow, ISODate, StageKey } from '@/domain/types';
import { formatLength, type LengthUnit, plural } from '@/ui/format';
import type { byPhase, Grown } from './grown';
import { type Neighbour, type Proposal, type Sowing, startedStage } from './propose';
import { type StandingTree, treeNoun } from './trees';

export { monthName };

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** 'leeks', 'leeks and lettuce', 'leeks, peas and lettuce'. */
export function listOf(words: readonly string[]): string {
  const last = words.at(-1) ?? '';
  return words.length < 2 ? last : `${words.slice(0, -1).join(', ')} and ${last}`;
}

// ── Dates ────────────────────────────────────────────────────────────────────

/** Without a year, a date is taken to be the nearest one. */
const needsYear = (date: ISODate, today: ISODate) =>
  daysBetween(today, date) > 330 || daysBetween(date, today) > 300;

/** 'Thu 14 May', or 'May 2023' when that is long ago or far ahead. */
export const dayWords = (date: ISODate, today: ISODate): string =>
  needsYear(date, today) ? `${formatMonth(date).split(' ')[0]} ${yearOf(date)}` : formatDay(date);

/** 'on Thu 14 May', or 'in May 2023' */
export const onWords = (date: ISODate, today: ISODate): string =>
  `${needsYear(date, today) ? 'in' : 'on'} ${dayWords(date, today)}`;

/** 'mid Apr', 'mid Apr 2029' */
export const aboutWords = (date: ISODate, today: ISODate): string =>
  `${formatAbout(date)}${needsYear(date, today) ? ` ${yearOf(date)}` : ''}`;

/** This close, people think in days. */
const NEAR_DAYS = 14;

/** For a job: 'Thu 14 May' when that is near, and otherwise 'about mid May'. */
const jobWords = (date: ISODate, today: ISODate): string =>
  Math.abs(daysBetween(today, date)) <= NEAR_DAYS ? formatDay(date) : roughly(date, today);

const roughly = (date: ISODate, today: ISODate) => `about ${aboutWords(date, today)}`;

const HARVESTING: readonly StageKey[] = ['firstHarvest', 'lastHarvest', 'clear'];

/**
 * '13 to 27 Feb' for a job, and 'late Jul to mid Sep' for what only the crop decides, unless the
 * user chose the days.
 */
export function windowWords(
  stage: StageKey,
  when: DateWindow,
  today: ISODate,
  { isChosen = false } = {},
): string {
  const words = formatRange(when, { about: HARVESTING.includes(stage) && !isChosen });
  return needsYear(when.from, today) ? `${words} ${yearOf(when.to)}` : words;
}

// ── How it is doing ──────────────────────────────────────────────────────────

export interface Progress {
  /** What has been done: 'Planted out Fri 25 Jun.' */
  done?: string;
  /** What comes next: 'Ready to lift from about mid Oct.' */
  next?: string;
}

/** How a planting is doing, in two short sentences at most. */
export function progressOf(grown: Grown, today: ISODate): Progress {
  const { status, expectation, planting, crop, row } = grown;
  const { actual } = planting;
  const say = (stage: StageKey) => stageWords(stage, crop, methodOf(crop, row.methodId));

  if (status === 'failed') return { done: 'It failed.' };
  if (status === 'cleared') {
    if (isOnlyAYear(row)) return { done: `Grew here in ${row.seasonYear}.` };
    const gone = actual.clear ?? actual.lastHarvest;
    return { done: gone ? `Cleared ${dayWords(gone, today)}.` : 'Cleared.' };
  }
  if (expectation.lapsed) return { done: 'It was not started in time for this season.' };

  if (status === 'planned') {
    const { next } = expectation;
    if (!next) return {};
    const { stage, due } = next;
    const job = say(stage).todo;
    const when = windowWords(stage, due, today);
    if (due.to < today) return { next: `${job} soon. It was planned for ${when}.` };
    return {
      next: due.from <= today ? `${job} now, until ${dayWords(due.to, today)}.` : `${job} ${when}.`,
    };
  }

  const start = expectation.get('plantOut') ?? expectation.get('sowDirect');
  const raised = (['hardenOff', 'prickOut', 'sowIndoors', 'sowDirect'] as const).find(
    (stage) => actual[stage],
  );
  if (start && raised && start.stage === 'plantOut' && start.state !== 'done') {
    const { from, to } = start.expected;
    return {
      done: `${say(raised).done} ${dayWords(actual[raised] as ISODate, today)}.`,
      next:
        from <= today
          ? `Ready to plant out, until ${jobWords(to, today)}.`
          : `Plant out from ${jobWords(from, today)}.`,
    };
  }

  const harvest = isPerennial(crop) ? seasonProgress(grown, today) : harvestProgress(grown, today);
  if (harvest.done || start?.state !== 'done') return harvest;
  return { done: `${say(start.stage).done} ${dayWords(start.expected.from, today)}.`, ...harvest };
}

/** The same in one piece: 'Planted out Fri 25 Jun. Ready to lift from about mid Oct.' */
export function statusWords(grown: Grown, today: ISODate): string {
  const { done, next } = progressOf(grown, today);
  return [done, next].filter(Boolean).join(' ') || 'Growing.';
}

/** For what is not to be picked, or not any more: 'Cut down from about mid Jun.' */
function clearingProgress({ crop, expectation, row }: Grown, today: ISODate): Progress {
  const end = expectation.get('clear');
  if (!end) return {};
  const { todo } = stageWords('clear', crop, methodOf(crop, row.methodId));
  const { from } = end.expected;
  return { next: from <= today ? `${todo} now.` : `${todo} from ${jobWords(from, today)}.` };
}

function harvestProgress(grown: Grown, today: ISODate): Progress {
  const { crop, expectation } = grown;
  const { verb, doing } = harvestWords(crop);
  const job = verb.toLowerCase();
  const first = expectation.get('firstHarvest');
  const last = expectation.get('lastHarvest') ?? expectation.get('clear');
  // A green manure is only cut down.
  if (!first) return clearingProgress(grown, today);
  if (first.state !== 'done') {
    const { from } = first.expected;
    return from <= today
      ? { next: `Should be ready to ${job} by now.` }
      : { next: `Ready to ${job} from ${roughly(from, today)}.` };
  }
  const done = `${capital(doing)} since ${dayWords(first.expected.from, today)}.`;
  if (!last || last.expected.to < today) return { done };
  const until = roughly(last.expected.to, today);
  const { style } = crop.harvest;
  if (style === 'once' || style === 'store') return { done, next: `${verb} the rest by ${until}.` };
  if (style === 'stand') return { done, next: `The rest keep in the ground until ${until}.` };
  return { done, next: `Expect more until ${until}.` };
}

/** Something that crops every year, once it is old enough, and until it is to be cleared. */
function seasonProgress(grown: Grown, today: ISODate): Progress {
  const { crop, expectation, ctx } = grown;
  const season = seasonAhead(expectation, { ...ctx, today });
  return season ? { next: seasonWords(season, crop, today) } : clearingProgress(grown, today);
}

/** 'In season, until about mid Jul.' or 'Start pulling from about mid Apr.' */
const seasonWords = ({ from, to }: DateWindow, crop: Crop, today: ISODate): string =>
  from <= today
    ? `In season, until ${roughly(to, today)}.`
    : `Start ${harvestWords(crop).doing} from ${roughly(from, today)}.`;

/** 'Start picking from about mid Aug.', or nothing for a tree that is not picked. */
export const treeWords = ({ crop, season }: StandingTree, today: ISODate): string =>
  crop && season ? seasonWords(season, crop, today) : '';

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
    const { as, date } = wish.started;
    const done = words(startedStage(wish.method, as)).done.toLowerCase();
    const since = `${amount}, ${done} ${dayWords(date, today)}.`;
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
    return `${amount}, every ${every} from ${from}.${season}`;
  }

  const isOpen = start.from <= today && today <= start.to;
  const range = `${start.from === start.to ? '' : 'from '}${windowWords(root, start, today)}`;
  const then = ready ? `, and ${job.toLowerCase()} from ${roughly(ready, today)}` : '';
  return `${amount}. ${words(root).todo} ${isOpen ? 'now' : range}${then}.`;
}

/** '80 leeks' or '4 sowings of 12 beetroot plants' */
export function amountWords({ crop, sowings }: Pick<Proposal, 'crop' | 'sowings'>): string {
  const [first] = sowings;
  const isScattered = first?.fit.pattern === 'scatter';
  const plants = isScattered || !first ? cropNoun(crop) : cropCount(crop, first.fit.count);
  return sowings.length > 1 ? `${sowings.length} sowings of ${plants}` : plants;
}

/** Where a plan that is changed or moved comes from. One without a bed is as good as new. */
type Before = { bed: Pick<Bed, 'id'> | null } | undefined;

/** '80 leeks planned in Bed 5', '80 leeks moved to Bed 5' or '80 leeks: plan changed'. */
export function doneWords(
  proposal: Pick<Proposal, 'crop' | 'sowings' | 'wish'>,
  bed: Pick<Bed, 'id' | 'name'>,
  before?: Before,
): string {
  const amount = capital(amountWords(proposal));
  if (!before) return `${amount} ${proposal.wish.started ? 'added to' : 'planned in'} ${bed.name}`;
  if (before.bed?.id === bed.id) return `${amount}: plan changed`;
  return `${amount} moved to ${bed.name}`;
}

// ── How many ─────────────────────────────────────────────────────────────────

/** Gaps between plants are small, so they are in centimetres or inches whatever the plot is in. */
export const gapWords = (cm: number, unit: LengthUnit): string =>
  formatLength(cm, unit === 'ft' ? 'ft' : 'cm');

/** '4 rows of 20, 15 cm apart with 30 cm between the rows' */
export function fitWords(fit: Fit, unit: LengthUnit): string {
  const { pattern, rows, positions, inRowCm, betweenRowCm } = fit;
  if (pattern === 'scatter') return 'Scattered over the ground and raked in';
  if (pattern === 'single' || positions.length === 1) return 'One, in the middle';
  const apart = gapWords(inRowCm, unit);
  const inRow = new Map<number, number>();
  for (const p of positions) inRow.set(p.row, (inRow.get(p.row) ?? 0) + 1);
  const most = Math.max(...inRow.values());
  const isEven = [...inRow.values()].every((n) => n === most);
  if (rows === 1) return `One row of ${most}, ${apart} apart`;
  const across = isEven ? `${rows} rows of ${most}` : `${rows} rows of up to ${most}`;
  if (pattern !== 'rows') return `${across}, ${apart} apart each way`;
  return `${across}, ${apart} apart with ${gapWords(betweenRowCm, unit)} between the rows`;
}

/** 'Leeks' at the start of a label. */
export const cropLabel = (crop: Parameters<typeof cropNoun>[0]): string => capital(cropNoun(crop));

/** How many of these plantings have a note. The grow list has no place for one. */
export const notesOf = (plantings: readonly Pick<Grown, 'row'>[]): number =>
  plantings.filter(({ row }) => row.notes).length;

/** What is lost with a plan that leaves its bed, or undefined when that is nothing. */
export function lostWords(plan: readonly Pick<Grown, 'row'>[]): string | undefined {
  const notes = notesOf(plan);
  return notes === 0 ? undefined : `${notes > 1 ? 'Its notes are' : 'Its note is'} not kept.`;
}
