/** The jobs that a planting or a tree gives rise to, each with its window and its reasons. */
import { addDays, daysBetween, inYearlyWindow, onYear, yearOf } from '../dates';
import { frostOutlook, isHarmedBy, type PlotFrost } from '../frost';
import { formatDay, formatRange } from '../reasons/format';
import { type Canes, supportJobs, supportOf, type Way } from '../spacing';
import type {
  Bed,
  Cover,
  Crop,
  DateWindow,
  ISODate,
  Planting,
  Reason,
  StageKey,
  Support,
  Task,
  Tree,
  WeatherDay,
} from '../types';
import { soilTemperature } from '../weather';
import { earlier, later, yearlyWindow } from './anchors';
import { bestDayWords, waitWords } from './best-day';
import {
  firstStage,
  isDugUp,
  isLifted,
  isPerennial,
  isPlantedDormant,
  methodOf,
  perennialSeasons,
  transplantAgeDays,
  withVariety,
} from './crop';
import {
  asPlanned,
  choiceOf,
  type Expectation,
  expectationOf,
  isInBed,
  lastChanceOf,
  type ScheduleContext,
  type Scheduled,
  statusOf,
} from './reflow';
import { cropsBeforeFrost } from './resolve';
import { cropNoun, harvestWords } from './words';

/** The crop that this one grows among: from when that can take it, and what there is to say. */
interface Company {
  way: Way;
  from: ISODate | null;
  ready: ISODate | null;
  reasons: readonly Reason[];
}

export interface TaskContext extends ScheduleContext {
  /** Observed and forecast days, in any order. Without them nothing waits for the weather. */
  weather?: readonly WeatherDay[] | undefined;
  /** The plot's own settings, because a frost pocket is colder than the forecast for the area. */
  frostSettings?: PlotFrost | undefined;
  /** The hour now, so that a night that is over does not hold anything back. */
  hour?: number | undefined;
  bed?: Pick<Bed, 'cover'> | undefined;
  /** The latest harvest logged for this planting, so that the next picking is spaced from it. */
  lastPicked?: ISODate | undefined;
  /** For a crop that grows among another: `companyOf` in domain/sharing. */
  company?: Company | undefined;
  /** How many supports go up for it, and what to have ready: `supportNeeds` in domain/spacing. */
  putUp?: { pieces: number; needs: string; canes?: Canes | undefined } | undefined;
  /** Something else is planned on its ground, from this day. */
  wantedFrom?: ISODate | undefined;
}

type TaskPlanting = Scheduled & Pick<Planting, 'id' | 'bedId' | 'successionIndex' | 'support'>;

/** A care job nobody ticked off stops being worth a line after this long. */
const CARE_LINGER_DAYS = 14;
const CARE_WINDOW_DAYS = 10;
/** Late thinning still does a lot of good, and nobody notices that it was forgotten. */
const THINNING_LINGERS_DAYS = 28;

/** Thinning what was sown in the ground. Those jobs all have a name that starts with "Thin". */
export const isThinning = ({ key }: Pick<Task, 'key'>): boolean => /:care:thin-/.test(key);

/** Leeks and roots stand until they are wanted, so there is no hurry between one and the next. */
const LIFT_EVERY_DAYS = 14;
/** Days between pickings when the crop does not say, by how it is harvested. */
const PICK_EVERY: Record<Crop['harvest']['style'], number> = {
  'pick-over': 3,
  'cut-and-come-again': 10,
  once: 7,
  store: 7,
  stand: LIFT_EVERY_DAYS,
};

const daysBetweenPickings = (crop: Crop): number =>
  crop.harvest.pickEveryDays ?? (isDugUp(crop) ? LIFT_EVERY_DAYS : PICK_EVERY[crop.harvest.style]);

/**
 * A job to pick again has the day of the last picking in its key, so each picking makes a new job.
 * Until then the key stays as it is while the dates move on, and "not ready yet" lasts. For the same
 * reason such a job is never to be marked as done: that would silence it until the next picking.
 */
const againKey = (id: string, picked: ISODate): string => `${id}:pick:${picked}`;

/** Asks after a crop that nobody has said anything about by the end of its season. */
export const overKey = (id: string): string => `${id}:over`;
export const isAskingAfter = ({ key }: Pick<Task, 'key'>): boolean => key.endsWith(':over');

/** The day of the last picking, for a job to pick again. Undefined for any other job. */
export const lastPickedOf = ({ key }: Pick<Task, 'key'>): ISODate | undefined =>
  /:pick:(\d{4}-\d\d-\d\d)$/.exec(key)?.[1];

/** The day to pick again: some days after the last time, and again after as many if nobody did. */
function nextPicking(crop: Crop, picked: ISODate, today: ISODate): ISODate {
  const every = daysBetweenPickings(crop);
  const rounds = Math.max(1, Math.floor(daysBetween(picked, today) / every));
  return addDays(picked, rounds * every);
}

/**
 * Every job still to do for a planting, in date order, from the ones that are overdue to next
 * year's. A job that has to wait for warmer soil or a frost-free forecast comes back as `wait`.
 */
export function tasksForPlanting(planting: TaskPlanting, ctx: TaskContext): Task[] {
  const e = expectationOf(planting, ctx);
  const status = statusOf(planting, ctx.today, ctx.crop, ctx.variety);
  if (status === 'failed' || status === 'cleared' || e.gone) return [];
  if (e.lapsed) return missedTasks(planting, e, ctx);
  const tasks = [
    ...missedTasks(planting, e, ctx),
    ...stageTasks(planting, e, ctx),
    ...careTasks(planting, e, ctx),
    ...supportTasks(planting, e, ctx),
    ...protectTasks(planting, e, ctx),
    ...(isPerennial(ctx.crop) && isInBed(e)
      ? yearlyTasks(
          { id: planting.id, plantingId: planting.id, ...bedOf(planting) },
          ctx.crop,
          {
            planted: inGroundFrom(e)?.from ?? null,
            firstHarvest: firstHarvestDay(e),
            gone: clearingDay(e),
            picked: ctx.lastPicked ?? null,
            ended: planting.actual.lastHarvest ?? null,
          },
          ctx,
          supportJobs(heldBy(planting, ctx)) !== undefined,
        )
      : []),
  ];
  return tasks.sort((a, b) => a.window.from.localeCompare(b.window.from));
}

/**
 * Pruning, feeding, thinning and picking for a tree that is linked to a crop. `picked` is the day of
 * its latest harvest, and `ended` of the latest that was the last of a season.
 */
export function tasksForTree(
  tree: Pick<Tree, 'id' | 'plantedYear'>,
  crop: Crop,
  today: ISODate,
  { picked = null, ended = null }: Partial<Pick<Stay, 'picked' | 'ended'>> = {},
): Task[] {
  const owner = { id: tree.id, treeId: tree.id };
  const times = { ...ageOf(tree, crop), gone: null, picked, ended };
  return yearlyTasks(owner, crop, times, { today }).sort((a, b) =>
    a.window.from.localeCompare(b.window.from),
  );
}

/** When a tree was planted, if anyone knows, and from when it is old enough to be picked. */
function ageOf(
  { plantedYear }: Pick<Tree, 'plantedYear'>,
  crop: Crop,
): Pick<Stay, 'planted' | 'firstHarvest'> {
  const planted = plantedYear ? onYear('01-01', plantedYear) : null;
  const years = crop.perennial?.yearsToFirstHarvest ?? 0; // not always a whole number
  return { planted, firstHarvest: planted && addDays(planted, Math.round(years * 365)) };
}

/**
 * The season in which a tree is picked next, or now while that is open, but not before it is old
 * enough. `ended` is the day of the latest harvest that was the last of a season. Null for a crop
 * that has no season every year.
 */
export function treeSeason(
  tree: Pick<Tree, 'plantedYear'>,
  crop: Crop,
  today: ISODate,
  { ended = null }: Partial<Pick<Stay, 'ended'>> = {},
): DateWindow | null {
  const { firstHarvest } = ageOf(tree, crop);
  const day = later(today, firstHarvest ?? today);
  const next = seasonFrom(day, { crop, variety: undefined }, ended);
  return next && { from: later(next.from, firstHarvest ?? next.from), to: next.to };
}

const bedOf = ({ bedId }: TaskPlanting) => (bedId ? { bedId } : {});

/** When it went, or will go, into its bed. */
const inGroundFrom = (e: Expectation): DateWindow | undefined =>
  (e.get('plantOut') ?? e.get('sowDirect'))?.expected;

const firstHarvestDay = (e: Expectation): ISODate | null =>
  e.get('firstHarvest')?.expected.from ?? null;

/** When a perennial is to make way, if that is planned at all. */
const clearingDay = (e: Expectation): ISODate | null => e.get('clear')?.expected.from ?? null;

// ── What nobody has said anything about ──────────────────────────────────────

/** Longer after its time than this, nobody is asked about it any more. */
const ASK_DAYS = 183;
const missedKey = (id: string): string => `${id}:missed`;
export const isAskingIf = ({ key }: Pick<Task, 'key'>): boolean => key.endsWith(':missed');

/**
 * Asks whether a crop went in, once its time is over and nobody has said so: one that was never
 * started, or plants that were raised and by now are only taken to be in their bed.
 */
function missedTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const { actual } = planting;
  const isRaised = Boolean(actual.sowIndoors ?? actual.sowDirect);
  const isAssumed = isRaised && e.get('plantOut')?.state === 'skipped' && !isKnownInBed(actual);
  const [first] = e.stages;
  const step = isAssumed ? e.get('plantOut') : e.lapsed ? first : undefined;
  if (!step || daysBetween(step.due.to, ctx.today) > ASK_DAYS) return [];
  const { stage, due } = step;
  const job = titleOf(stage, cropNoun(ctx.crop), planting, ctx);
  return [
    {
      ...{ plantingId: planting.id, ...bedOf(planting) },
      key: missedKey(planting.id),
      kind: KIND[stage],
      title: `Did you ${job.charAt(0).toLowerCase()}${job.slice(1)}?`,
      window: { ...due },
      reasons: [{ kind: 'season', note: `It was due ${formatRange(due)}` }],
      action: { stage },
    },
  ];
}

const isKnownInBed = ({ plantOut, firstHarvest, lastHarvest, clear }: Planting['actual']) =>
  Boolean(plantOut ?? firstHarvest ?? lastHarvest ?? clear);

// ── Stages ───────────────────────────────────────────────────────────────────

const KIND: Record<StageKey, Task['kind']> = {
  sowIndoors: 'sow-indoors',
  prickOut: 'prick-out',
  hardenOff: 'harden-off',
  plantOut: 'plant-out',
  sowDirect: 'sow-direct',
  firstHarvest: 'harvest',
  lastHarvest: 'harvest',
  clear: 'clear',
};

function stageTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const { crop } = ctx;
  const noun = cropNoun(crop);
  const base = { plantingId: planting.id, ...bedOf(planting) };
  const tasks: Task[] = [];
  const lastChance = lastChanceOf(planting, ctx);
  for (const { stage, state, due } of e.stages) {
    if (state === 'done' || state === 'skipped') continue;
    if (stage === 'firstHarvest' || stage === 'lastHarvest') continue; // see harvestTask
    if (stage === 'clear' && isLifted(crop)) continue;
    const task: Task = {
      ...base,
      key: `${planting.id}:${stage}`,
      kind: KIND[stage],
      title: titleOf(stage, noun, planting, ctx),
      window: stage === 'clear' ? clearingOf(e, due, ctx) : { ...due },
      reasons: stageReasons(planting, stage, e, ctx),
      action: { stage },
      ...(lastChance && state === 'next' && isStart(stage) && { lastChance }),
    };
    const waitFor = due.from <= ctx.today ? reasonsToWait(planting, stage, ctx) : null;
    const until = task.lastChance ? earlier(due.to, task.lastChance) : due.to;
    const onWhichDay = waitFor ? dayReasons(planting, stage, until, waitFor, ctx) : [];
    if (waitFor && waitFor.blocks.length > 0) {
      const verb = task.title.charAt(0).toLowerCase() + task.title.slice(1);
      tasks.push({
        ...task,
        key: `${task.key}:wait`,
        kind: 'wait',
        title: `Wait to ${verb}`,
        reasons: [...waitFor.blocks, ...onWhichDay],
      });
    } else {
      tasks.push({
        ...task,
        reasons: [...(waitFor?.clears ?? []), ...onWhichDay, ...task.reasons],
      });
    }
  }
  const harvest = isPerennial(crop) ? null : harvestTask(planting, e, ctx);
  return harvest ? [...tasks, harvest] : tasks;
}

const isStart = (stage: StageKey): boolean =>
  stage === 'sowIndoors' || stage === 'sowDirect' || stage === 'plantOut';

/** What stood the winter runs to seed in the course of this many days. */
const CLEARING_DAYS = 21;

/** How long a crop that comes again in spring may stand: until its ground is wanted, at the latest. */
const standsUntil = ({ to }: DateWindow, { wantedFrom }: TaskContext): ISODate =>
  wantedFrom ? earlier(to, addDays(wantedFrom, -1)) : to;

/** The spring in which it is cut again, if it can stand that long. */
function springOf({ again }: Expectation, ctx: TaskContext): DateWindow | null {
  const to = again && standsUntil(again, ctx);
  return again && to && to > again.from ? { from: again.from, to } : null;
}

function clearingOf({ again }: Expectation, due: DateWindow, ctx: TaskContext): DateWindow {
  const to = again && standsUntil(again, ctx);
  if (!to || to <= due.to) return { ...due };
  return { from: later(due.from, addDays(to, -CLEARING_DAYS)), to };
}

function titleOf(
  stage: StageKey,
  noun: string,
  planting: TaskPlanting,
  ctx: Pick<TaskContext, 'crop' | 'variety' | 'company'>,
): string {
  const { crop } = ctx;
  const nth = planting.successionIndex ? `, sowing ${planting.successionIndex + 1}` : '';
  switch (stage) {
    case 'sowIndoors':
      return `Sow ${noun} indoors${nth}`;
    case 'sowDirect':
      return `Sow ${noun}${nth}`;
    case 'prickOut':
      return `Prick out the ${noun}`;
    case 'hardenOff':
      return `Start hardening off the ${noun}`;
    case 'plantOut':
      return firstStage(methodOf(crop, planting.methodId)) === 'plantOut'
        ? `Plant ${noun}`
        : `Plant out the ${noun}`;
    case 'clear': {
      if (crop.category === 'green-manure') return `Cut down the ${noun}`;
      const down = supportJobs(heldBy(planting, ctx))?.takeDown;
      return `Clear the ${noun}${down ? ` and ${down}` : ''}`;
    }
    default:
      return harvestTitle(noun, crop);
  }
}

/** Days by which a job has moved out of the window planned for it. A window that narrows is on time. */
function movedOutOf(planned: DateWindow, due: DateWindow): number {
  if (due.to > planned.to) return daysBetween(planned.to, due.to);
  return Math.min(0, daysBetween(planned.from, due.from));
}

/** Nobody needs telling that a crop is a day or two behind. */
const isNotable = (driftDays: number) => Math.abs(driftDays) >= 3;

const harvestTitle = (noun: string, crop: Crop): string => `${harvestWords(crop).verb} ${noun}`;

function stageReasons(
  planting: TaskPlanting,
  stage: StageKey,
  e: Expectation,
  ctx: TaskContext,
): Reason[] {
  const reasons: Reason[] = [];
  const planned = asPlanned(planting, ctx)[stage];
  const due = e.get(stage)?.due;
  const drift = planned && due ? movedOutOf(planned, due) : 0;
  if (stage === 'hardenOff') {
    const out = e.get('plantOut')?.expected;
    if (out)
      reasons.push({
        kind: 'season',
        note: `Ready to plant out from about ${formatDay(out.from)}`,
      });
  } else if (stage !== 'clear' && due) {
    reasons.push({ kind: 'season', note: `Best done ${formatRange(due)} here` });
  } else if (ctx.crop.category === 'green-manure') {
    // RHS, jobs for September: what to do with one where the soil is not dug.
    const text = 'Leave it on the bed under cardboard for six to eight weeks before you plant';
    reasons.push({ kind: 'text', text });
  }
  const hardening = stage === 'plantOut' ? e.get('hardenOff') : undefined;
  if (hardening && hardening.state !== 'done' && hardening.due.from <= ctx.today) {
    reasons.push({ kind: 'text', text: 'They have not been logged as hardening off' });
  }
  reasons.push(...coversToHave(stage, ctx));
  if (isNotable(drift)) reasons.push({ kind: 'drift', days: drift, plantingId: planting.id });
  return reasons;
}

// ── Weather gates ────────────────────────────────────────────────────────────

/** The next few mornings may be this much colder than a seed needs. It sits out a cool spell. */
const COOL_SPELL_C = 1;
/** Glass and plastic keep the soil warmer than the forecast for open ground says. */
const WARMS_SOIL: readonly Cover[] = ['cloche', 'coldframe', 'polytunnel', 'greenhouse'];

const degrees = (c: number) => `${Math.round(c * 10) / 10 || 0} °C`.replace('-', '−');

interface Gate {
  /** Why to wait. Empty when nothing stands in the way. */
  blocks: Reason[];
  /** What was checked and found to be fine. */
  clears: Reason[];
}

/** Minimum temperatures more than a week from now are too uncertain to act on. */
const NIGHTS_AHEAD = 7;

/** Which day it could be done on, or is best done on, where the forecast tells them apart. */
function dayReasons(
  planting: TaskPlanting,
  stage: StageKey,
  until: ISODate,
  now: Gate,
  ctx: TaskContext,
): Reason[] {
  const { weather, today, hour } = ctx;
  if (!weather || (stage !== 'sowDirect' && stage !== 'plantOut')) return [];
  // The main crop of a bed is waited for as well, and that has nothing to do with the weather.
  if (now.blocks.some(({ kind }) => kind === 'sharing')) return [];
  // The frost of a cold morning belongs to that day, so a day to come starts before dawn.
  const isHeldBackOn = (date: ISODate) => {
    if (date === today) return now.blocks.length > 0;
    const nights = NIGHTS_AHEAD + 1 - daysBetween(today, date);
    const then = { ...ctx, today: date, hour: 0 };
    return reasonsToWait(planting, stage, then, nights).blocks.length > 0;
  };
  const isUnderGlass = WARMS_SOIL.includes(ctx.bed?.cover ?? 'open');
  const text =
    now.blocks.length > 0
      ? waitWords(weather, today, isHeldBackOn)
      : isUnderGlass
        ? null
        : bestDayWords(weather, { today, until, hour }, isHeldBackOn);
  return text ? [{ kind: 'text', text }] : [];
}

function reasonsToWait(
  planting: TaskPlanting,
  stage: StageKey,
  ctx: TaskContext,
  nights = NIGHTS_AHEAD,
): Gate {
  const gate: Gate = { blocks: [], clears: [] };
  if (stage !== 'sowDirect' && stage !== 'plantOut') return gate;
  const { crop, today, weather, frostSettings, hour, company } = ctx;
  if (company?.from && today < company.from) {
    gate.blocks.push(
      ...company.reasons.filter((r) => r.kind === 'sharing' && r.fact === 'too-soon'),
    );
  } else if (company?.from && company.ready && today < company.ready) {
    const text = 'The main crop is still small, but any later would be too late for them';
    gate.clears.push({ kind: 'text', text });
  }
  if (!weather) return gate;
  const cover = ctx.bed?.cover ?? 'open';

  const needC = methodOf(crop, planting.methodId).minSoilTempC;
  const soil = WARMS_SOIL.includes(cover) ? null : soilTemperature(weather, today);
  if (needC !== undefined && soil) {
    const { recentC, coldestAheadC } = soil;
    if (recentC < needC) {
      gate.blocks.push({ kind: 'soil-temp', c: recentC, needC });
    } else if (coldestAheadC !== null && coldestAheadC < needC - COOL_SPELL_C) {
      const text = `Soil is ${degrees(recentC)} now, but will drop to about ${degrees(coldestAheadC)} this week`;
      gate.blocks.push({ kind: 'text', text });
    } else {
      gate.clears.push({ kind: 'soil-temp', c: recentC, needC });
    }
  }

  // Seed is safe in the ground for longer than the forecast can see.
  if (stage === 'plantOut' && !isPlantedDormant(planting.methodId)) {
    const grown = withVariety(crop, ctx.variety);
    const [coldest] = frostOutlook(weather, today, { frost: frostSettings, hour, nights })
      .filter((night) => isHarmedBy(night, grown, cover))
      .sort((a, b) => a.tMinC - b.tMinC);
    if (coldest) gate.blocks.push(...coldest.reasons);
  }
  return gate;
}

// ── Harvest ──────────────────────────────────────────────────────────────────

function harvestTask(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task | null {
  const { crop } = ctx;
  const [first, last] = [e.get('firstHarvest'), e.get('lastHarvest')];
  if (!first || last?.state === 'done') return null;
  const noun = cropNoun(crop);
  const base = {
    kind: 'harvest' as const,
    plantingId: planting.id,
    ...bedOf(planting),
    title: harvestTitle(noun, crop),
  };
  const usual = last?.expected.to ?? addDays(first.expected.to, crop.harvest.durationDays);
  const spring = ctx.today > usual ? springOf(e, ctx) : null;
  const until = spring?.to ?? usual;
  const signs: Reason[] = crop.harvest.readyWhen
    ? [{ kind: 'text', text: crop.harvest.readyWhen }]
    : [];
  const lastOfIt = (window: DateWindow): Task => ({
    ...base,
    key: `${planting.id}:lastHarvest`,
    title: `${harvestWords(crop).verb} the last of the ${noun}`,
    window,
    reasons: [{ kind: 'text', text: 'Log it as the last harvest, and the ground counts as free' }],
    action: { stage: 'lastHarvest' },
  });

  if (first.state !== 'done') {
    const from = later(first.expected.from, spring?.from ?? first.expected.from);
    // Nobody logged lifting any. By now they have been eaten, or are past eating.
    if (isLifted(crop) && later(until, from) < ctx.today) {
      const text = 'Its season is over, and nothing has been noted';
      return {
        ...lastOfIt({ from, to: until }),
        key: overKey(planting.id),
        title: `What became of the ${noun}?`,
        reasons: [{ kind: 'text', text }],
      };
    }
    const starts = { plantOut: inGroundFrom(e), firstHarvest: first.expected };
    const isTooLate = ctx.frost && !cropsBeforeFrost(choiceOf(planting, ctx), starts, ctx.frost);
    return {
      ...base,
      key: `${planting.id}:firstHarvest`,
      window: { from, to: later(until, from) },
      reasons: [
        ...signs,
        isTooLate
          ? { kind: 'text', text: 'Frost is likely before there is anything to pick' }
          : { kind: 'season', note: `First harvest expected ${formatRange(first.expected)}` },
        ...(isNotable(e.driftDays)
          ? [{ kind: 'drift' as const, days: e.driftDays, plantingId: planting.id }]
          : []),
      ],
      action: { stage: 'firstHarvest' },
    };
  }
  const picked = ctx.lastPicked ?? first.expected.from;
  // Little grows in the depth of winter.
  const from = later(nextPicking(crop, picked, ctx.today), spring?.from ?? picked);
  // Garlic, onions and maincrop potatoes come up all together. What is left is the last of them.
  const isAllAtOnce = isLifted(crop) && crop.harvest.style === 'store';
  if (from > until || isAllAtOnce) {
    // Other crops have a job for clearing the bed. Lifting is what clears it here.
    if (!last || !isLifted(crop)) return null;
    return lastOfIt(
      isAllAtOnce ? { from: picked, to: later(until, picked) } : { ...last.expected },
    );
  }
  return {
    ...base,
    key: againKey(planting.id, picked),
    window: { from, to: until },
    reasons: [...signs, { kind: 'season', note: `Last picked ${formatDay(picked)}` }],
  };
}

// ── Care and protection ──────────────────────────────────────────────────────

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * A name for each job to use in its key. Later jobs of the same name are numbered by their place in
 * the crop's list, so that ticking one off leaves the others, this year and every year.
 */
function keyNames(names: readonly string[]): string[] {
  const slugs = names.map(slug);
  return slugs.map((name, i) => {
    const nth = slugs.slice(0, i).filter((other) => other === name).length + 1;
    return nth === 1 ? name : `${name}-${nth}`;
  });
}

/** Where a job for a stage that this way of growing leaves out counts from, if it is wanted at all. */
const STANDS_IN: Partial<Record<StageKey, StageKey>> = {
  prickOut: 'sowIndoors',
  hardenOff: 'plantOut',
  plantOut: 'sowDirect',
};

/**
 * The days that a job counts from. Null when the job is not for this way of growing: seedlings
 * raised in modules are not thinned, and what is sown in its bed is not potted on.
 */
function anchorFor(e: Expectation, stage: StageKey): DateWindow | null {
  const other = STANDS_IN[stage];
  return (e.get(stage) ?? (other && e.get(other)))?.expected ?? null;
}

/**
 * Days that a job comes later for a crop that is sown where it grows. One that is so many days after
 * planting out is for plants that were weeks old by then.
 */
export function laterFromSeed(
  crop: Crop,
  { afterStage, offsetDays }: Crop['care'][number],
): number {
  return afterStage === 'plantOut' && offsetDays > 0 ? transplantAgeDays(crop) : 0;
}

/** The first day for one of the crop's jobs. Null when this way of growing has no need of it. */
export function careDay(e: Expectation, crop: Crop, care: Crop['care'][number]): ISODate | null {
  const anchor = anchorFor(e, care.afterStage);
  const wait = e.get(care.afterStage) ? 0 : laterFromSeed(crop, care);
  return anchor && addDays(anchor.from, care.offsetDays + wait);
}

/** What holds it up. Beans that climb the sweetcorn need no canes. */
const heldBy = (
  planting: Pick<Planting, 'support'>,
  { crop, variety, company }: Pick<TaskContext, 'crop' | 'variety' | 'company'>,
): Support => supportOf(planting, withVariety(crop, variety), company?.way === 'climbs');

/**
 * Days from when a crop goes into the ground to when it needs holding up, unless its file says when.
 * What it climbs is there before it. A cane goes in with its plant, so that it harms no roots later.
 */
const HELD_AFTER_DAYS: Partial<Record<Support, number>> = {
  canes: 0,
  cage: 0,
  sticks: 28,
  'stakes-and-string': 28,
};
const HELD_BEFORE_DAYS = 7;

/** The job of putting up what holds a crop, and no other. */
export const isPuttingUp = ({ key }: Pick<Task, 'key'>): boolean => key.includes(':support:');

/** The job of putting up what holds it, with what that takes. */
function supportTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const { care, perennial, supports = [] } = ctx.crop;
  const support = heldBy(planting, ctx);
  const jobs = supportJobs(support, ctx.putUp?.pieces);
  // What is put up anew every year is one of the yearly jobs.
  if (!jobs || perennial?.yearlyCare.some((c) => c.putsUpSupport)) return [];
  const goesIn = anchorFor(e, 'plantOut')?.from ?? null;
  const own = care.find((c) => c.putsUpSupport);
  const after = HELD_AFTER_DAYS[support] ?? -HELD_BEFORE_DAYS;
  const from = own ? careDay(e, ctx.crop, own) : goesIn && addDays(goesIn, after);
  if (!from) return [];
  const to = goesIn && from < goesIn ? goesIn : addDays(from, CARE_WINDOW_DAYS);
  // The crop's file is about the usual one.
  const texts = [ctx.putUp?.needs, support === supports[0] ? own?.note : undefined];
  const task: Task = {
    // Another support is another job, also when the first one was put up already.
    key: `${planting.id}:support:${support}`,
    kind: 'care',
    title: jobs.putUp,
    window: { from, to },
    plantingId: planting.id,
    ...bedOf(planting),
    reasons: texts.flatMap((text) => (text ? [{ kind: 'text', text }] : [])),
  };
  return [task].filter((t) => addDays(t.window.to, CARE_LINGER_DAYS) >= ctx.today);
}

function careTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const names = keyNames(ctx.crop.care.map((c) => c.name));
  const tasks = ctx.crop.care.flatMap((care, i): Task[] => {
    const from = careDay(e, ctx.crop, care);
    if (!from || care.putsUpSupport) return [];
    return [
      {
        key: `${planting.id}:care:${names[i]}`,
        kind: 'care',
        title: care.name,
        window: { from, to: addDays(from, CARE_WINDOW_DAYS) },
        plantingId: planting.id,
        ...bedOf(planting),
        reasons: care.note ? [{ kind: 'text', text: care.note }] : [],
      },
    ];
  });
  return tasks.filter((t) => lastDayOf(t, e) >= ctx.today);
}

/** Until when a care job is worth a line. Nobody thins what is ready to pick, or has been moved. */
function lastDayOf(task: Task, e: Expectation): ISODate {
  const { to } = task.window;
  if (!isThinning(task)) return addDays(to, CARE_LINGER_DAYS);
  const moved = e.get('plantOut');
  if (moved?.state === 'done') return addDays(moved.expected.from, -1);
  const next = (moved ?? e.get('firstHarvest'))?.expected.from;
  const last = addDays(to, THINNING_LINGERS_DAYS);
  return next ? earlier(last, later(to, next)) : last;
}

const SATISFIED_BY: Record<Crop['protection'][number]['type'], readonly Cover[]> = {
  fleece: ['fleece', 'cloche', 'coldframe', 'polytunnel', 'greenhouse'],
  mesh: ['mesh', 'fleece'],
  netting: ['mesh', 'fleece'],
  cloche: ['cloche', 'coldframe', 'polytunnel', 'greenhouse'],
  collar: [],
};

const COVER_NOUN: Record<Crop['protection'][number]['type'], string> = {
  fleece: 'fleece',
  mesh: 'insect mesh',
  netting: 'netting',
  cloche: 'a cloche',
  collar: 'collars',
};

const HAVE = 'Have ';

/** What to have ready on the day that a crop goes into the ground: one reason, or none. */
export function coversToHave(stage: StageKey, ctx: Pick<TaskContext, 'crop' | 'bed'>): Reason[] {
  if ((stage !== 'plantOut' && stage !== 'sowDirect') || isPerennial(ctx.crop)) return [];
  const covers = coversToBring(ctx.crop, stage, ctx.bed?.cover ?? 'open');
  if (covers.length === 0) return [];
  return [{ kind: 'text', text: `${HAVE}${covers.join(' and ')} ready to cover them` }];
}

/** 'Have insect mesh ready to cover them.' Empty for a job that needs no cover. */
export function bringWords({ reasons }: Pick<Task, 'reasons'>): string {
  const [said] = reasons.flatMap((one) =>
    one.kind === 'text' && one.text.startsWith(HAVE) ? [`${one.text}.`] : [],
  );
  return said ?? '';
}

/** What to bring along on the day that they go into the ground. The job itself comes after that. */
function coversToBring(crop: Crop, stage: StageKey, cover: Cover): string[] {
  const types = crop.protection
    .filter((p) => !p.fromStage || p.fromStage === stage)
    .filter((p) => !SATISFIED_BY[p.type].includes(cover))
    .map((p) => COVER_NOUN[p.type]);
  return [...new Set(types)];
}

const PROTECT_VERB: Record<Crop['protection'][number]['type'], (noun: string) => string> = {
  fleece: (noun) => `Cover the ${noun} with fleece`,
  mesh: (noun) => `Cover the ${noun} with insect mesh`,
  netting: (noun) => `Net the ${noun}`,
  cloche: (noun) => `Put a cloche over the ${noun}`,
  collar: (noun) => `Put collars round the ${noun}`,
};

type CoverType = Crop['protection'][number]['type'];

/** 'insect mesh', 'collars' */
export const coverNoun = (type: CoverType): string => COVER_NOUN[type];

/** A cover that a planting wants, whether or not it is in the ground yet. */
export interface CoverNeed {
  type: CoverType;
  /** When to put it on. */
  window: DateWindow;
  why: string[];
}

/**
 * What to put over a crop, one for each cover, however many pests it keeps off. Without what the
 * bed has already, and without what is long past. What a perennial needs is in its yearly care.
 */
export const coversWanted = (planting: TaskPlanting, ctx: TaskContext): CoverNeed[] =>
  coverNeeds(expectationOf(planting, ctx), ctx);

function coverNeeds(e: Expectation, ctx: TaskContext): CoverNeed[] {
  if (isPerennial(ctx.crop)) return [];
  const cover = ctx.bed?.cover ?? 'open';
  const inGround: StageKey = e.get('plantOut') ? 'plantOut' : 'sowDirect';
  const needs = new Map<CoverType, CoverNeed>();
  for (const { type, why, fromStage } of ctx.crop.protection) {
    if (SATISFIED_BY[type].includes(cover)) continue;
    const when = (fromStage && anchorFor(e, fromStage)) ?? anchorFor(e, inGround);
    if (!when || addDays(when.to, CARE_LINGER_DAYS) < ctx.today) continue;
    const same = needs.get(type);
    if (same) {
      same.why.push(why);
      if (when.from < same.window.from) same.window = { ...when };
      continue;
    }
    needs.set(type, { type, window: { ...when }, why: [why] });
  }
  return [...needs.values()];
}

/** The key of the job of putting a cover on. */
export const protectKey = (plantingId: string, type: CoverType): string =>
  `${plantingId}:protect:${type}`;

function protectTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  // There is nothing to cover until they are in the ground.
  if (!isInBed(e)) return [];
  return coverNeeds(e, ctx).map(({ type, window, why }) => ({
    key: protectKey(planting.id, type),
    kind: 'protect',
    title: PROTECT_VERB[type](cropNoun(ctx.crop)),
    window,
    plantingId: planting.id,
    ...bedOf(planting),
    reasons: why.map((text) => ({ kind: 'text', text })),
  }));
}

// ── Every year ───────────────────────────────────────────────────────────────

interface Owner {
  id: string;
  plantingId?: string;
  bedId?: string;
  treeId?: string;
}

/** This year's occurrence of a yearly window while it is open, otherwise the next one. */
export function nextOccurrence(when: readonly [string, string], today: ISODate): DateWindow {
  const year = yearOf(today);
  const start = inYearlyWindow(today, when) && when[0] > today.slice(5) ? year - 1 : year;
  const occurrence = yearlyWindow(when, start);
  return occurrence.to >= today ? occurrence : yearlyWindow(when, start + 1);
}

/**
 * The season in which a perennial is picked next, or now while that is open, but not before it has
 * settled in, and only for as long as it is to stay. Once the last of a season is in, that is next
 * year's. Null when there is none: it is to be cleared before that, or the crop has no season of its
 * own every year. It takes the plants to be there still, so ask `statusOf` and `e.lapsed` first.
 */
export function seasonAhead(
  e: Expectation,
  { crop, variety, today }: ScheduleContext,
): DateWindow | null {
  if (!isPerennial(crop)) return null;
  const settled = firstHarvestDay(e);
  const last = e.get('lastHarvest');
  const ended = last?.state === 'done' ? last.expected.from : null;
  const next = seasonFrom(later(today, settled ?? today), { crop, variety }, ended);
  if (!next) return null;
  const season = { from: later(next.from, settled ?? next.from), to: next.to };
  return whileThere(season, clearingDay(e), today);
}

/**
 * The season of a perennial that is open on a day, or else the next one. `ended` is the day on which
 * the last of a season was picked.
 */
function seasonFrom(
  day: ISODate,
  { crop, variety }: Pick<ScheduleContext, 'crop' | 'variety'>,
  ended: ISODate | null = null,
): DateWindow | null {
  const [next] = perennialSeasons(crop, variety)
    .map((w) => nextOccurrence(w, day))
    .sort((a, b) => a.from.localeCompare(b.from));
  if (!next) return null;
  const isOver = ended !== null && ended >= next.from && ended <= day;
  return isOver ? seasonFrom(addDays(next.to, 1), { crop, variety }) : next;
}

/** The part of a window that comes before a clearing. Null when nothing is left of it from today. */
function whileThere(when: DateWindow, gone: ISODate | null, today: ISODate): DateWindow | null {
  if (!gone) return when;
  const to = earlier(when.to, addDays(gone, -1));
  return to < later(when.from, today) ? null : { from: when.from, to };
}

interface Stay {
  /** Null when it was there before the app was used. */
  planted: ISODate | null;
  firstHarvest: ISODate | null;
  /** Null when nobody has planned to clear it. */
  gone: ISODate | null;
  /** The latest picking, if one was logged. */
  picked: ISODate | null;
  /** The latest picking that was said to be the last of its season. */
  ended: ISODate | null;
}

function yearlyTasks(
  { id, ...owner }: Owner,
  crop: Crop,
  { planted, firstHarvest, gone, picked, ended }: Stay,
  { today, variety }: Pick<ScheduleContext, 'today' | 'variety'>,
  isHeldUp = false,
): Task[] {
  const { perennial } = crop;
  if (!perennial) return [];
  const names = keyNames(perennial.yearlyCare.map((c) => c.name));
  const care = perennial.yearlyCare.flatMap((c, i): Task[] => {
    if (c.putsUpSupport && !isHeldUp) return [];
    const next = nextOccurrence(c.window, today);
    // A job that was already in season when it was planted is for plants that have been there a year.
    const isNew = planted !== null && next.from < planted;
    const year = isNew ? yearlyWindow(c.window, yearOf(next.from) + 1) : next;
    // Until the day before it goes: some jobs, such as pegging down runners, are for what follows.
    const when = whileThere(year, gone, today);
    if (!when) return [];
    return [
      {
        ...owner,
        key: `${id}:yearly:${names[i]}:${yearOf(when.from)}`,
        kind: owner.treeId ? 'tree-care' : 'care',
        title: c.name,
        window: when,
        reasons: c.note ? [{ kind: 'text', text: c.note }] : [],
      },
    ];
  });
  const harvests = perennialSeasons(crop, variety).flatMap((w): Task[] => {
    const open = nextOccurrence(w, today);
    const isPicked = picked !== null && picked >= open.from;
    const again = isPicked ? nextPicking(crop, picked, today) : null;
    // Once the last of it is in, what comes next is next year's.
    const isOver = (ended !== null && ended >= open.from) || (again !== null && again > open.to);
    const season = isOver ? nextOccurrence(w, addDays(open.to, 1)) : open;
    if (firstHarvest && season.to < firstHarvest) return [];
    const from = (isOver ? null : again) ?? later(season.from, firstHarvest ?? season.from);
    const when = whileThere({ from, to: season.to }, gone, today);
    if (!when) return [];
    const note =
      isPicked && !isOver ? `Last picked ${formatDay(picked)}` : `In season ${formatRange(when)}`;
    return [
      {
        ...owner,
        key: isPicked && !isOver ? againKey(id, picked) : `${id}:harvest:${season.from}`,
        kind: 'harvest',
        title: harvestTitle(cropNoun(crop), crop),
        window: when,
        reasons: [
          ...(crop.harvest.readyWhen
            ? [{ kind: 'text' as const, text: crop.harvest.readyWhen }]
            : []),
          { kind: 'season', note },
        ],
      },
    ];
  });
  return [...care, ...harvests];
}
