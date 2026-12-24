/** The jobs that a planting or a tree gives rise to, each with its window and its reasons. */
import { addDays, daysBetween, inYearlyWindow, onYear, yearOf } from '../dates';
import { AIR_FROST_C, frostOutlook, GRASS_FROST_C } from '../frost';
import { formatDay, formatRange } from '../reasons/format';
import type {
  Bed,
  Cover,
  Crop,
  DateWindow,
  FrostSettings,
  ISODate,
  Planting,
  Reason,
  StageKey,
  Task,
  Tree,
  WeatherDay,
} from '../types';
import { soilTemperature } from '../weather';
import { earlier, later, yearlyWindow } from './anchors';
import {
  firstStage,
  isDugUp,
  isLifted,
  isPerennial,
  isPlantedDormant,
  methodOf,
  perennialSeasons,
  withVariety,
} from './crop';
import {
  asPlanned,
  choiceOf,
  type Expectation,
  expectationOf,
  isInBed,
  type ScheduleContext,
  type Scheduled,
  statusOf,
} from './reflow';
import { cropsBeforeFrost } from './resolve';
import { cropNoun, harvestWords } from './words';

export interface TaskContext extends ScheduleContext {
  /** Observed and forecast days, in any order. Without them nothing waits for the weather. */
  weather?: readonly WeatherDay[] | undefined;
  /** The plot's own settings, because a frost pocket is colder than the forecast for the area. */
  frostSettings?: FrostSettings | undefined;
  /** The hour now, so that a night that is over does not hold anything back. */
  hour?: number | undefined;
  bed?: Pick<Bed, 'cover'> | undefined;
  /** The latest harvest logged for this planting, so that the next picking is spaced from it. */
  lastPicked?: ISODate | undefined;
}

type TaskPlanting = Scheduled & Pick<Planting, 'id' | 'bedId' | 'successionIndex'>;

/** A care job nobody ticked off stops being worth a line after this long. */
const CARE_LINGER_DAYS = 14;
const CARE_WINDOW_DAYS = 10;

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
 * Every job still to do for a planting, in date order, from the ones that are overdue to next
 * year's. A job that has to wait for warmer soil or a frost-free forecast comes back as `wait`.
 */
export function tasksForPlanting(planting: TaskPlanting, ctx: TaskContext): Task[] {
  const e = expectationOf(planting, ctx);
  const status = statusOf(planting, ctx.today, ctx.crop, ctx.variety);
  if (status === 'failed' || status === 'cleared' || e.lapsed) return [];
  const tasks = [
    ...stageTasks(planting, e, ctx),
    ...careTasks(planting, e, ctx),
    ...protectTasks(planting, e, ctx),
    ...(isPerennial(ctx.crop) && isInBed(e)
      ? yearlyTasks(
          { id: planting.id, plantingId: planting.id, ...bedOf(planting) },
          ctx.crop,
          {
            planted: inGroundFrom(e)?.from ?? null,
            firstHarvest: firstHarvestDay(e),
            gone: clearingDay(e),
          },
          ctx,
        )
      : []),
  ];
  return tasks.sort((a, b) => a.window.from.localeCompare(b.window.from));
}

/** Pruning, feeding, thinning and picking for a tree that is linked to a crop. */
export function tasksForTree(
  tree: Pick<Tree, 'id' | 'plantedYear'>,
  crop: Crop,
  today: ISODate,
): Task[] {
  const planted = tree.plantedYear ? onYear('01-01', tree.plantedYear) : null;
  const years = crop.perennial?.yearsToFirstHarvest ?? 0; // not always a whole number
  const firstHarvest = planted && addDays(planted, Math.round(years * 365));
  const owner = { id: tree.id, treeId: tree.id };
  const times = { planted, firstHarvest, gone: null };
  return yearlyTasks(owner, crop, times, { today }).sort((a, b) =>
    a.window.from.localeCompare(b.window.from),
  );
}

const bedOf = ({ bedId }: TaskPlanting) => (bedId ? { bedId } : {});

/** When it went, or will go, into its bed. */
const inGroundFrom = (e: Expectation): DateWindow | undefined =>
  (e.get('plantOut') ?? e.get('sowDirect'))?.expected;

const firstHarvestDay = (e: Expectation): ISODate | null =>
  e.get('firstHarvest')?.expected.from ?? null;

/** When a perennial is to make way, if that is planned at all. */
const clearingDay = (e: Expectation): ISODate | null => e.get('clear')?.expected.from ?? null;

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
  for (const { stage, state, due } of e.stages) {
    if (state === 'done' || state === 'skipped') continue;
    if (stage === 'firstHarvest' || stage === 'lastHarvest') continue; // see harvestTask
    if (stage === 'clear' && isLifted(crop)) continue;
    const task: Task = {
      ...base,
      key: `${planting.id}:${stage}`,
      kind: KIND[stage],
      title: titleOf(stage, noun, planting, crop),
      window: { ...due },
      reasons: stageReasons(planting, stage, e, ctx),
      action: { stage },
    };
    const waitFor = due.from <= ctx.today ? reasonsToWait(planting, stage, ctx) : null;
    if (waitFor && waitFor.blocks.length > 0) {
      const verb = task.title.charAt(0).toLowerCase() + task.title.slice(1);
      tasks.push({
        ...task,
        key: `${task.key}:wait`,
        kind: 'wait',
        title: `Wait to ${verb}`,
        reasons: waitFor.blocks,
      });
    } else {
      tasks.push({ ...task, reasons: [...(waitFor?.clears ?? []), ...task.reasons] });
    }
  }
  const harvest = isPerennial(crop) ? null : harvestTask(planting, e, ctx);
  return harvest ? [...tasks, harvest] : tasks;
}

function titleOf(stage: StageKey, noun: string, planting: TaskPlanting, crop: Crop): string {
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
    case 'clear':
      return crop.category === 'green-manure' ? `Dig in the ${noun}` : `Clear the ${noun}`;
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
  }
  const hardening = stage === 'plantOut' ? e.get('hardenOff') : undefined;
  if (hardening && hardening.state !== 'done' && hardening.due.from <= ctx.today) {
    reasons.push({ kind: 'text', text: 'They have not been logged as hardening off' });
  }
  if (isNotable(drift)) reasons.push({ kind: 'drift', days: drift, plantingId: planting.id });
  return reasons;
}

// ── Weather gates ────────────────────────────────────────────────────────────

/** The next few mornings may be this much colder than a seed needs. It sits out a cool spell. */
const COOL_SPELL_C = 1;
/** Glass and plastic keep the soil warmer than the forecast for open ground says. */
const WARMS_SOIL: readonly Cover[] = ['cloche', 'coldframe', 'polytunnel', 'greenhouse'];
/** RHS: heavy fleece keeps off about 2 °C of frost. The rest are taken to do about the same. */
const COVER_WARMTH_C: Record<Cover, number> = {
  open: 0,
  mesh: 0,
  fleece: 2,
  cloche: 2,
  coldframe: 2,
  polytunnel: 2,
  greenhouse: 2,
};

const degrees = (c: number) => `${Math.round(c * 10) / 10 || 0} °C`.replace('-', '−');

interface Gate {
  /** Why to wait. Empty when nothing stands in the way. */
  blocks: Reason[];
  /** What was checked and found to be fine. */
  clears: Reason[];
}

function reasonsToWait(planting: TaskPlanting, stage: StageKey, ctx: TaskContext): Gate {
  const gate: Gate = { blocks: [], clears: [] };
  if (!ctx.weather || (stage !== 'sowDirect' && stage !== 'plantOut')) return gate;
  const { crop, today, weather, frostSettings, hour } = ctx;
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
  const { hardiness } = withVariety(crop, ctx.variety);
  if (stage === 'plantOut' && hardiness !== 'hardy' && !isPlantedDormant(planting.methodId)) {
    // Frost on the grass is enough to harm a tender plant in the open. The rest stand a little.
    const isTender = hardiness === 'tender';
    const limitC = (isTender ? GRASS_FROST_C : AIR_FROST_C) - COVER_WARMTH_C[cover];
    const isBare = COVER_WARMTH_C[cover] === 0;
    const [coldest] = frostOutlook(weather, today, { frost: frostSettings, hour })
      .filter((night) => night.tMinC <= limitC || (isTender && isBare))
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
  const until = last?.expected.to ?? addDays(first.expected.to, crop.harvest.durationDays);
  const signs: Reason[] = crop.harvest.readyWhen
    ? [{ kind: 'text', text: crop.harvest.readyWhen }]
    : [];

  if (first.state !== 'done') {
    const { from } = first.expected;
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
  // A new job every few days, so that ticking one off does not silence the rest of the season.
  const picked = ctx.lastPicked ?? first.expected.from;
  const every = daysBetweenPickings(crop);
  const rounds = Math.max(1, Math.floor(daysBetween(picked, ctx.today) / every));
  const from = addDays(picked, rounds * every);
  // Garlic, onions and maincrop potatoes come up all together. What is left is the last of them.
  const isAllAtOnce = isLifted(crop) && crop.harvest.style === 'store';
  if (from > until || isAllAtOnce) {
    // Other crops have a job for clearing the bed. Lifting is what clears it here.
    if (!last || !isLifted(crop)) return null;
    return {
      ...base,
      key: `${planting.id}:lastHarvest`,
      title: `${harvestWords(crop).verb} the last of the ${noun}`,
      window: isAllAtOnce ? { from: picked, to: later(until, picked) } : { ...last.expected },
      reasons: [
        { kind: 'text', text: 'Log it as the last harvest, and the ground counts as free' },
      ],
      action: { stage: 'lastHarvest' },
    };
  }
  return {
    ...base,
    key: `${planting.id}:pick:${from}`,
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

/** The first day for one of the crop's jobs. Null when this way of growing has no need of it. */
export function careDay(e: Expectation, care: Crop['care'][number]): ISODate | null {
  const anchor = anchorFor(e, care.afterStage);
  return anchor && addDays(anchor.from, care.offsetDays);
}

function careTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const names = keyNames(ctx.crop.care.map((c) => c.name));
  const tasks = ctx.crop.care.flatMap((care, i): Task[] => {
    const from = careDay(e, care);
    if (!from) return [];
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
  return tasks.filter((t) => addDays(t.window.to, CARE_LINGER_DAYS) >= ctx.today);
}

const SATISFIED_BY: Record<Crop['protection'][number]['type'], readonly Cover[]> = {
  fleece: ['fleece', 'cloche', 'coldframe', 'polytunnel', 'greenhouse'],
  mesh: ['mesh', 'fleece'],
  netting: ['mesh', 'fleece'],
  cloche: ['cloche', 'coldframe', 'polytunnel', 'greenhouse'],
  collar: [],
};

const PROTECT_VERB: Record<Crop['protection'][number]['type'], (noun: string) => string> = {
  fleece: (noun) => `Cover the ${noun} with fleece`,
  mesh: (noun) => `Cover the ${noun} with insect mesh`,
  netting: (noun) => `Net the ${noun}`,
  cloche: (noun) => `Put a cloche over the ${noun}`,
  collar: (noun) => `Put collars round the ${noun}`,
};

function protectTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  // What a perennial needs comes round every year, so it is part of its yearly care.
  if (isPerennial(ctx.crop)) return [];
  const cover = ctx.bed?.cover ?? 'open';
  const inGround: StageKey = e.get('plantOut') ? 'plantOut' : 'sowDirect';
  // One job for each cover, however many pests it keeps off.
  const tasks = new Map<string, Task>();
  for (const p of ctx.crop.protection) {
    if (SATISFIED_BY[p.type].includes(cover)) continue;
    const when = (p.fromStage && anchorFor(e, p.fromStage)) ?? anchorFor(e, inGround);
    if (!when || addDays(when.to, CARE_LINGER_DAYS) < ctx.today) continue;
    const why: Reason = { kind: 'text', text: p.why };
    const same = tasks.get(p.type);
    if (same) {
      same.reasons.push(why);
      if (when.from < same.window.from) same.window = { ...when };
      continue;
    }
    tasks.set(p.type, {
      key: `${planting.id}:protect:${p.type}`,
      kind: 'protect',
      title: PROTECT_VERB[p.type](cropNoun(ctx.crop)),
      window: { ...when },
      plantingId: planting.id,
      ...bedOf(planting),
      reasons: [why],
    });
  }
  return [...tasks.values()];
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
 * settled in, and only for as long as it is to stay. Null when there is none: it is to be cleared
 * before that, or the crop has no season of its own every year. It takes the plants to be there
 * still, so ask `statusOf` and `e.lapsed` first.
 */
export function seasonAhead(
  e: Expectation,
  { crop, variety, today }: ScheduleContext,
): DateWindow | null {
  if (!isPerennial(crop)) return null;
  const settled = firstHarvestDay(e);
  const [next] = perennialSeasons(crop, variety)
    .map((w) => nextOccurrence(w, later(today, settled ?? today)))
    .sort((a, b) => a.from.localeCompare(b.from));
  if (!next) return null;
  const season = { from: later(next.from, settled ?? next.from), to: next.to };
  return whileThere(season, clearingDay(e), today);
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
}

function yearlyTasks(
  { id, ...owner }: Owner,
  crop: Crop,
  { planted, firstHarvest, gone }: Stay,
  { today, variety }: Pick<ScheduleContext, 'today' | 'variety'>,
): Task[] {
  const { perennial } = crop;
  if (!perennial) return [];
  const names = keyNames(perennial.yearlyCare.map((c) => c.name));
  const care = perennial.yearlyCare.flatMap((c, i): Task[] => {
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
    const season = nextOccurrence(w, today);
    if (firstHarvest && season.to < firstHarvest) return [];
    const from = later(season.from, firstHarvest ?? season.from);
    const when = whileThere({ from, to: season.to }, gone, today);
    if (!when) return [];
    return [
      {
        ...owner,
        key: `${id}:harvest:${season.from}`,
        kind: 'harvest',
        title: harvestTitle(cropNoun(crop), crop),
        window: when,
        reasons: [
          ...(crop.harvest.readyWhen
            ? [{ kind: 'text' as const, text: crop.harvest.readyWhen }]
            : []),
          { kind: 'season', note: `In season ${formatRange(when)}` },
        ],
      },
    ];
  });
  return [...care, ...harvests];
}
