/** What to buy for the plan besides seed: compost, covers, canes, young plants and boards. */
import { edgingOf } from '../beds';
import { compostWords, conditionTasks, litresFor, spreads } from '../condition';
import { addDays, dateInZone, daysBetween, yearOf } from '../dates';
import { boundsOfPoints, localBedShape, outline, type Vec } from '../geometry';
import { capital, formatAbout, formatRange, listOf, plural, small } from '../reasons';
import { dueInOn } from '../rotation';
import {
  type CoverNeed,
  coverNoun,
  coversWanted,
  cropNoun,
  isPuttingUp,
  protectKey,
  statusOf,
  tasksForPlanting,
  withVariety,
} from '../schedule';
import { comesFrom, isUsable, packetsIn, type SeedBox, wantedTitle, wishesIn } from '../seeds';
import { type Canes, long } from '../spacing';
import {
  isSettledByWarning,
  latestDecisions,
  nameList,
  type Placed,
  type PlotOutlook,
  type PlotRecords,
  placePlantings,
} from '../tasks';
import type { Bed, DateWindow, ISODate, Plot, Shape, Task, TaskState } from '../types';

export type BuyKind = 'compost' | 'cover' | 'support' | 'plants' | 'boards';

/** One line of the list. */
export interface BuyLine {
  /** What the user's tick is kept under, as a `taskKey`. One line can stand for several beds. */
  keys: readonly [string, ...string[]];
  kind: BuyKind;
  /** 'Compost for 8 beds', 'Insect mesh for Bed 4' */
  title: string;
  /** How much, and what for: one or more sentences. */
  detail: string;
  /** When it is needed. Null when nothing in the plan says. */
  window: DateWindow | null;
  canes?: Canes;
}

export interface ShoppingRecords
  extends Pick<PlotRecords, 'beds' | 'plantings' | 'harvests' | 'amendments'>,
    Pick<SeedBox, 'packets' | 'growItems' | 'taskStates'> {
  plot: Pick<Plot, 'createdAt' | 'location'>;
}

type Outlook = Pick<PlotOutlook, 'library' | 'today' | 'frost'>;

/** Things are bought for the year ahead, as seed is. */
const AHEAD_DAYS = 365;

/**
 * Everything the plan needs in the next twelve months, what is needed first at the top. What was
 * bought `before` has lines of its own. A page gives the ticks that were there when it was opened, so
 * that its lines stay the same while it is being ticked off.
 */
export function shoppingList(
  records: ShoppingRecords,
  outlook: Outlook,
  before: ShoppingRecords['taskStates'] = records.taskStates,
): BuyLine[] {
  const { today } = outlook;
  const decided = latestDecisions(records.taskStates);
  const isSettled = (key: string) => ['done', 'dismissed'].includes(decided.get(key)?.state ?? '');
  const placed = placePlantings(records, outlook).filter(({ planting, ctx }) => {
    const status = statusOf(planting, today, ctx.crop, ctx.variety);
    return planting.bedId !== null && status !== 'failed' && status !== 'cleared';
  });
  const at: At = { records, outlook, placed, decided, before: latestDecisions(before), isSettled };
  return [
    ...compostLines(at),
    ...coverLines(at),
    ...supportLines(at),
    ...plantLines(at),
    ...boardLines(at),
  ]
    .filter((line) => !line.window || startOf(line) <= addDays(today, AHEAD_DAYS))
    .sort((a, b) => startOf(a).localeCompare(startOf(b)) || a.title.localeCompare(b.title));
}

const startOf = ({ window }: BuyLine) => window?.from ?? '~';

interface At {
  records: ShoppingRecords;
  outlook: Outlook;
  /** What is in a bed, or is to go into one. */
  placed: readonly Placed[];
  decided: ReadonlyMap<string, TaskState>;
  /** The same, as it was when the list was opened. */
  before: ReadonlyMap<string, TaskState>;
  /** Whether a job has been done or turned down, so that nothing has to be bought for it. */
  isSettled: (key: string) => boolean;
}

const earlier = (a: ISODate, b: ISODate) => (a < b ? a : b);

const buyKey = (key: string) => `buy:${key}`;

const bedNamed = (beds: readonly Bed[], id: string | null | undefined) =>
  beds.find((bed) => bed.id === id)?.name;

/** More beds than this are counted and not named. */
const NAMED_BEDS = 3;
const bedsWords = (names: readonly string[]) =>
  names.length > NAMED_BEDS ? plural(names.length, 'bed') : nameList([...names]);

/** From the first day that any of them starts to the first day that one runs out. */
const windowOf = (windows: readonly DateWindow[]): DateWindow => ({
  from: windows.map(({ from }) => from).reduce(earlier),
  to: windows.map(({ to }) => to).reduce(earlier),
});

/** In groups by a key, in the order in which each first comes up. */
function grouped<T>(all: readonly T[], keyOf: (one: T) => string): [T, ...T[]][] {
  const groups = new Map<string, [T, ...T[]]>();
  for (const one of all) {
    const group = groups.get(keyOf(one));
    if (group) group.push(one);
    else groups.set(keyOf(one), [one]);
  }
  return [...groups.values()];
}

// ── Compost and manure ───────────────────────────────────────────────────────

/** A line for what can go on in the same month, because it comes in one delivery. */
function compostLines({ records, outlook: { library, today }, before, isSettled }: At): BuyLine[] {
  const { beds, plantings, amendments } = records;
  const on = { beds, plantings, amendments, crops: library.crop };
  const jobs = conditionTasks(on, today).filter((task) => spreads(task) && !isSettled(task.key));
  const month = ({ window: { from } }: Task) => (from > today ? from : today).slice(0, 7);
  // One whose amount nobody can tell has a line of its own, or it would hide the amount of the rest.
  const isKnown = (task: Task) => litresFor(task, on, today) !== null;
  // What has been bought does not count towards what is still to buy.
  const isHad = ({ key }: Task) => before.get(buyKey(key))?.state === 'done';
  const batch = (t: Task) => `${spreads(t)} ${month(t)} ${isKnown(t)} ${isHad(t)}`;
  return grouped(jobs, batch).map((tasks) => {
    const [first, ...others] = tasks;
    const names = tasks.flatMap(({ bedId }) => bedNamed(beds, bedId) ?? []);
    return {
      keys: [buyKey(first.key), ...others.map(({ key }) => buyKey(key))],
      kind: 'compost',
      title: `${capital(spreads(first) ?? '')} for ${bedsWords(names)}`,
      detail:
        compostWords(tasks, on, today)
          .replace(/^That is about/, 'About')
          .replace(/, for all.*/, '.') || 'A bucketful for each plant.',
      window: windowOf(tasks.map(({ window }) => window)),
    };
  });
}

// ── Covers ───────────────────────────────────────────────────────────────────

/** A cover stands clear of low crops, and nobody puts one over beans at their full height. */
const COVER_HEIGHT_CM = [30, 120] as const;

/** What does the work of another, where a crop wants both by the same time. */
const COVERED_BY: Partial<Record<CoverNeed['type'], CoverNeed['type']>> = {
  netting: 'mesh',
  fleece: 'cloche',
};

/** A cover that goes on so soon after the other was wanted still does for it. */
const SOON_ENOUGH_DAYS = 14;

/** Peas want a net against birds from sowing, and mesh only once they flower, so they get both. */
const isDoneBy = (need: CoverNeed, other: CoverNeed): boolean =>
  other.type === COVERED_BY[need.type] &&
  other.window.from <= addDays(need.window.from, SOON_ENOUGH_DAYS);

/** A line for each cover of each bed. One piece does for all that grows there in a year. */
function coverLines({
  records: { beds },
  outlook: { today },
  placed,
  decided,
  isSettled,
}: At): BuyLine[] {
  const needs = placed.flatMap((one) => {
    const wanted = coversWanted(one.planting, one.ctx);
    return wanted
      .filter((need) => !wanted.some((other) => isDoneBy(need, other)))
      .filter(
        ({ type }) =>
          !isSettled(protectKey(one.planting.id, type)) &&
          !isSettledByWarning(
            { key: protectKey(one.planting.id, type), plantingId: one.planting.id },
            decided,
          ),
      )
      .filter((need) => need.window.from <= addDays(today, AHEAD_DAYS))
      .map((need) => ({ ...one, need }));
  });
  return grouped(needs, ({ planting, need }) => `${planting.bedId} ${need.type}`).flatMap((all) => {
    const [{ planting, need }] = all;
    const bed = beds.find(({ id }) => id === planting.bedId);
    if (!bed) return [];
    const crops = [...new Set(all.map(({ ctx }) => cropNoun(ctx.crop)))];
    const why = [...new Set(all.flatMap(({ need }) => need.why))];
    const when = windowOf(all.map(({ need }) => need.window));
    const size = need.type === 'collar' ? collarsFor(all) : `${sizeOver(all, bed, need.type)}, `;
    return {
      keys: [buyKey(`${need.type}:${bed.id}:${yearOf(when.from)}`)],
      kind: 'cover',
      title: `${capital(coverNoun(need.type).replace(/^a /, ''))} for ${bed.name}`,
      detail: `${size}for the ${listOf(crops, 'and')}. ${why.join('. ')}.`,
      window: when,
    };
  });
}

/** 'About 12, ', or 'One for each plant, ' */
function collarsFor(all: readonly Placed[]): string {
  const counts = all.map(({ planting }) => planting.plantCount ?? 0);
  if (counts.includes(0)) return 'One for each plant, ';
  return `About ${counts.reduce((sum, count) => sum + count, 0)}, `;
}

/** 'About 4.5 by 3 m': over the ground of the crops, and down to the soil on every side. */
function sizeOver(all: readonly Placed[], bed: Bed, type: CoverNeed['type']): string {
  const regions = all.map(({ planting }): Shape => planting.region ?? localBedShape(bed.shape));
  const box = boundsOfPoints(regions.flatMap(outline));
  const [low, high] = COVER_HEIGHT_CM;
  const tallest = Math.max(...all.map(({ ctx }) => withVariety(ctx.crop, ctx.variety).height.cm));
  // A cloche has sides of its own, and fleece is for the first weeks.
  const height =
    { cloche: 0, fleece: low }[type as string] ?? Math.min(high, Math.max(low, tallest));
  const sides = [box.w, box.h].map((cm) => halfMetres(cm + 2 * height));
  const [longer, shorter] = [Math.max(...sides), Math.min(...sides)];
  return `About ${longer} by ${shorter} m`;
}

/** Up to the next half metre. */
const halfMetres = (cm: number): number => Math.ceil(cm / 50) / 2;

// ── Canes and other supports ─────────────────────────────────────────────────

function supportLines({ records: { beds }, placed, isSettled }: At): BuyLine[] {
  return placed.flatMap(({ planting, ctx }) => {
    const job = tasksForPlanting(planting, ctx).find(isPuttingUp);
    if (!job || !ctx.putUp?.needs || isSettled(job.key)) return [];
    const bed = bedNamed(beds, planting.bedId);
    return {
      keys: [buyKey(job.key)],
      kind: 'support',
      title: `For the ${cropNoun(ctx.crop)}${bed ? ` in ${bed}` : ''}`,
      detail: ctx.putUp.needs,
      window: job.window,
      ...(ctx.putUp.canes && { canes: ctx.putUp.canes }),
    };
  });
}

/** 'In all, 48 canes of 2.4 m and 6 of 1.2 m.' Empty when one line says it all. */
export function canesWords(lines: readonly BuyLine[]): string {
  const canes = lines.flatMap((line) => line.canes ?? []);
  if (canes.length < 2) return '';
  const byLength = new Map<number, number>();
  for (const { count, lengthCm } of canes) {
    byLength.set(lengthCm, (byLength.get(lengthCm) ?? 0) + count);
  }
  const parts = [...byLength]
    .sort(([a], [b]) => b - a)
    .map(([cm, count], i) => `${i === 0 ? plural(count, 'cane') : count} of ${long(cm)}`);
  return `In all, ${listOf(parts, 'and')}. Canes last for years, so count what you have.`;
}

// ── Young plants ─────────────────────────────────────────────────────────────

/** What is bought as plants, as the plan or the grow list has it. */
function plantLines({ records, outlook }: At): BuyLine[] {
  const { library, frost, today } = outlook;
  const box: SeedBox = { ...records, crops: library.crop, frost, today };
  const packets = packetsIn(box).filter(isUsable);
  return wishesIn(box).flatMap((wish) => {
    const id = wish.planting?.id ?? wish.item?.id;
    if (wish.stock !== 'plants' || !id) return [];
    if (packets.some((packet) => comesFrom(wish, packet))) return [];
    const count = wish.planting?.plantCount;
    const bed = bedNamed(records.beds, wish.planting?.bedId);
    return {
      keys: [buyKey(`plants:${id}`)],
      kind: 'plants',
      title: wantedTitle(wish),
      detail: [count && `About ${count}`, bed ? `for ${bed}` : 'no bed yet']
        .filter(Boolean)
        .join(', ')
        .replace(/^./, (letter) => letter.toUpperCase())
        .concat('.'),
      window: { from: wish.start, to: wish.start },
    };
  });
}

// ── Boards ───────────────────────────────────────────────────────────────────

/** A bed that has been on the map for longer than this has its boards. */
const NEW_BED_DAYS = 120;

/**
 * Boards for a raised bed that was put on the map lately, and that nothing has been done in. The
 * beds that came with the plot were there already.
 */
function boardLines({ records, outlook: { today }, placed }: At): BuyLine[] {
  const { beds, plantings, amendments, plot } = records;
  const zone = plot.location?.timezone;
  const setUp = dateInZone(plot.createdAt, zone);
  return beds.flatMap((bed) => {
    const added = dateInZone(bed.createdAt, zone);
    const isNew = added > addDays(setUp, 1) && daysBetween(added, today) <= NEW_BED_DAYS;
    if (!isNew || edgingOf(bed) !== 'timber') return [];
    const isInUse =
      amendments.some(({ bedId }) => bedId === bed.id) ||
      plantings.some((p) => p.bedId === bed.id && Object.keys(p.actual).length > 0);
    if (isInUse) return [];
    const [first] = placed
      .filter(({ planting }) => planting.bedId === bed.id)
      .flatMap(({ planting }) => dueInOn(planting) ?? [])
      .sort();
    const height = bed.soilDepthCm ? `, ${bed.soilDepthCm} cm high` : '';
    return {
      keys: [buyKey(`boards:${bed.id}`)],
      kind: 'boards',
      title: `Boards for ${bed.name}`,
      detail: `About ${long(perimeter(outline(bed.shape)))} to go all the way round${height}. The bed is new on your map.`,
      window: first ? { from: first, to: first } : null,
    };
  });
}

const perimeter = (points: readonly Vec[]): number =>
  points.reduce((sum, { x, y }, i) => {
    const next = points[(i + 1) % points.length] ?? { x, y };
    return sum + Math.hypot(next.x - x, next.y - y);
  }, 0);

// ── In words ─────────────────────────────────────────────────────────────────

/** Beyond this, a day could be taken for that of another year. */
const SAME_YEAR_DAYS = 300;

/** 'Needed in the week of 12 Apr.', or 'Needed now, by late Mar at the latest.' */
export function neededWords({ window }: Pick<BuyLine, 'window'>, today: ISODate): string {
  if (!window) return 'Needed once you plan something there.';
  const { from, to } = window;
  if (from <= today) {
    return to > addDays(today, 7)
      ? `Needed from now, by ${formatAbout(to)} at the latest.`
      : 'Needed now.';
  }
  // 1 January 2024 was a Monday.
  const monday = addDays(from, -(((daysBetween('2024-01-01', from) % 7) + 7) % 7));
  const year = daysBetween(today, from) > SAME_YEAR_DAYS ? ` ${yearOf(monday)}` : '';
  return `Needed in the week of ${formatRange({ from: monday, to: monday })}${year}.`;
}

/** The list as plain text for a note or an order, a line for each thing. */
export const shoppingText = (lines: readonly BuyLine[], today: ISODate): string =>
  lines
    .map((line) => {
      const [amount = ''] = line.detail.split(/\.(?=\s|$)/);
      return `${line.title}: ${small(amount)}. ${neededWords(line, today)}`;
    })
    .join('\n');

/** Whether the user has all of it, or has bought it. */
export const isBought = (
  { keys }: Pick<BuyLine, 'keys'>,
  states: ShoppingRecords['taskStates'],
): boolean => {
  const decided = latestDecisions(states);
  return keys.every((key) => decided.get(key)?.state === 'done');
};
