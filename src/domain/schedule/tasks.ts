/** The jobs that a planting or a tree gives rise to, each with its window and its reasons. */
import { addDays, daysBetween, inYearlyWindow, onYear, yearOf } from '../dates';
import { formatDay, formatRange } from '../reasons/format';
import type {
  Bed,
  Cover,
  Crop,
  DateWindow,
  ISODate,
  Planting,
  Reason,
  StageKey,
  Task,
  Tree,
  WeatherDay,
} from '../types';
import { later, yearlyWindow } from './anchors';
import {
  firstStage,
  isDugUp,
  isLifted,
  isPerennial,
  isPlantedDormant,
  methodOf,
  perennialSeasons,
  rootStage,
  withVariety,
} from './crop';
import {
  choiceOf,
  type Expectation,
  expectationOf,
  type ScheduleContext,
  statusOf,
} from './reflow';
import { cropsBeforeFrost } from './resolve';
import { cropNoun } from './words';

export interface TaskContext extends ScheduleContext {
  /** Observed and forecast days, in any order. Without them nothing waits for the weather. */
  weather?: readonly WeatherDay[] | undefined;
  bed?: Pick<Bed, 'cover'> | undefined;
  /** The latest harvest logged for this planting, so that the next picking is spaced from it. */
  lastPicked?: ISODate | undefined;
}

type TaskPlanting = Pick<
  Planting,
  'id' | 'bedId' | 'plan' | 'actual' | 'failed' | 'methodId' | 'successionIndex'
>;

/** A care job nobody ticked off stops being worth a line after this long. */
const CARE_LINGER_DAYS = 14;
const CARE_WINDOW_DAYS = 10;

/** Leeks and roots stand until they are wanted, so there is no hurry between one and the next. */
const LIFT_EVERY_DAYS = 14;
/** Days between pickings, by how the crop is harvested. */
const PICK_EVERY: Record<Crop['harvest']['style'], number> = {
  'pick-over': 3,
  'cut-and-come-again': 10,
  once: 7,
  store: 7,
};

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
    ...(isPerennial(ctx.crop) && hasSettled(planting, e)
      ? yearlyTasks(
          { id: planting.id, plantingId: planting.id, ...bedOf(planting) },
          ctx.crop,
          firstHarvestDay(e),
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
  const settled = tree.plantedYear
    ? onYear('01-01', tree.plantedYear + (crop.perennial?.yearsToFirstHarvest ?? 0))
    : null;
  return yearlyTasks({ id: tree.id, treeId: tree.id }, crop, settled, { today }).sort((a, b) =>
    a.window.from.localeCompare(b.window.from),
  );
}

const bedOf = ({ bedId }: TaskPlanting) => (bedId ? { bedId } : {});

const hasSettled = (planting: TaskPlanting, e: Expectation) =>
  e.established || rootStage(planting.actual) !== null;

const firstHarvestDay = (e: Expectation): ISODate | null =>
  e.get('firstHarvest')?.expected.from ?? null;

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
      window: due,
      reasons: stageReasons(planting, stage, e, ctx.today),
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

/** Nobody needs telling that a crop is a day or two behind. */
const isNotable = (driftDays: number) => Math.abs(driftDays) >= 3;

/** How the kitchen's share leaves the plant, where it is not simply picked. */
const HARVEST_VERB: Partial<Record<Crop['glyph'], string>> = {
  salad: 'Cut',
  brassica: 'Cut',
  herb: 'Cut',
  flower: 'Cut',
  asparagus: 'Cut',
  artichoke: 'Cut',
  rhubarb: 'Pull',
};

function harvestTitle(noun: string, crop: Crop): string {
  const isWholeSquash = crop.glyph === 'cucurbit' && crop.harvest.style !== 'pick-over';
  const verb = isDugUp(crop)
    ? 'Lift'
    : isWholeSquash
      ? 'Cut'
      : (HARVEST_VERB[crop.glyph] ?? 'Pick');
  return `${verb} ${noun}`;
}

function stageReasons(
  planting: TaskPlanting,
  stage: StageKey,
  e: Expectation,
  today: ISODate,
): Reason[] {
  const reasons: Reason[] = [];
  const planned = planting.plan[stage];
  const due = e.get(stage)?.due;
  const drift = planned && due ? daysBetween(planned.to, due.to) : 0;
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
  if (hardening && hardening.state !== 'done' && hardening.due.from <= today) {
    reasons.push({ kind: 'text', text: 'They have not been logged as hardening off' });
  }
  if (isNotable(drift)) reasons.push({ kind: 'drift', days: drift, plantingId: planting.id });
  return reasons;
}

// ── Weather gates ────────────────────────────────────────────────────────────

const FROST_LOOKAHEAD_DAYS = 7;
/** A tender plant suffers in a ground frost, which comes with 2 °C at head height. */
const FROST_LIMIT_C = { tender: 2, 'half-hardy': 0 } as const;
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

/**
 * The soil temperature that seeds feel: the mean of the last five days, or null without data. To a
 * tenth of a degree, as it is shown, so that a job never waits for a number that it has reached.
 */
function recentSoilTemp(weather: readonly WeatherDay[], today: ISODate): number | null {
  return meanSoilTemp(weather, addDays(today, -4), today);
}

function meanSoilTemp(weather: readonly WeatherDay[], from: ISODate, to: ISODate): number | null {
  const temps = weather.flatMap((d) =>
    d.date >= from && d.date <= to && d.soilTemp6cmC !== undefined ? [d.soilTemp6cmC] : [],
  );
  if (temps.length === 0) return null;
  return Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10;
}

const nightC = (day: WeatherDay) => day.night?.minC ?? day.tMinC;

/** The coldest night in the coming week, when it is cold enough to harm the crop. */
function frostAhead(weather: readonly WeatherDay[], today: ISODate, limitC: number): Reason | null {
  const nights = weather.filter(
    (d) => d.date > today && d.date <= addDays(today, FROST_LOOKAHEAD_DAYS) && nightC(d) <= limitC,
  );
  const [first] = nights.sort((a, b) => nightC(a) - nightC(b));
  return first ? { kind: 'frost-risk', date: first.date, tMinC: nightC(first) } : null;
}

interface Gate {
  /** Why to wait. Empty when nothing stands in the way. */
  blocks: Reason[];
  /** What was checked and found to be fine. */
  clears: Reason[];
}

function reasonsToWait(planting: TaskPlanting, stage: StageKey, ctx: TaskContext): Gate {
  const gate: Gate = { blocks: [], clears: [] };
  const { weather, today, crop } = ctx;
  if (!weather || (stage !== 'sowDirect' && stage !== 'plantOut')) return gate;
  const cover = ctx.bed?.cover ?? 'open';

  const needC = methodOf(crop, planting.methodId).minSoilTempC;
  const nowC = recentSoilTemp(weather, today);
  if (needC !== undefined && nowC !== null) {
    const aheadC = meanSoilTemp(weather, addDays(today, 1), addDays(today, 5)) ?? nowC;
    const isWarm = nowC >= needC && aheadC >= needC - 1;
    const c = isWarm ? nowC : Math.min(nowC, aheadC);
    (isWarm ? gate.clears : gate.blocks).push({ kind: 'soil-temp', c, needC });
  }

  const { hardiness } = withVariety(crop, ctx.variety);
  // Seed is safe in the ground for longer than the forecast can see.
  if (stage === 'plantOut' && hardiness !== 'hardy' && !isPlantedDormant(planting.methodId)) {
    const frost = frostAhead(weather, today, FROST_LIMIT_C[hardiness] - COVER_WARMTH_C[cover]);
    if (frost) gate.blocks.push(frost);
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
    const ground = (e.get('plantOut') ?? e.get('sowDirect'))?.expected;
    const starts = { plantOut: ground, firstHarvest: first.expected };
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
  const every = isDugUp(crop) ? LIFT_EVERY_DAYS : PICK_EVERY[crop.harvest.style];
  const rounds = Math.max(1, Math.floor(daysBetween(picked, ctx.today) / every));
  const from = addDays(picked, rounds * every);
  if (from > until) return null;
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

function careTasks(planting: TaskPlanting, e: Expectation, ctx: TaskContext): Task[] {
  const names = keyNames(ctx.crop.care.map((c) => c.name));
  const tasks = ctx.crop.care.flatMap((care, i): Task[] => {
    const anchor = anchorFor(e, care.afterStage);
    if (!anchor) return [];
    const from = addDays(anchor.from, care.offsetDays);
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
      if (when.from < same.window.from) same.window = when;
      continue;
    }
    tasks.set(p.type, {
      key: `${planting.id}:protect:${p.type}`,
      kind: 'protect',
      title: PROTECT_VERB[p.type](cropNoun(ctx.crop)),
      window: when,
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

function yearlyTasks(
  { id, ...owner }: Owner,
  crop: Crop,
  firstHarvest: ISODate | null,
  { today, variety }: Pick<ScheduleContext, 'today' | 'variety'>,
): Task[] {
  const { perennial } = crop;
  if (!perennial) return [];
  const names = keyNames(perennial.yearlyCare.map((c) => c.name));
  const care = perennial.yearlyCare.map((c, i): Task => {
    const when = nextOccurrence(c.window, today);
    return {
      ...owner,
      key: `${id}:yearly:${names[i]}:${yearOf(when.from)}`,
      kind: owner.treeId ? 'tree-care' : 'care',
      title: c.name,
      window: when,
      reasons: c.note ? [{ kind: 'text', text: c.note }] : [],
    };
  });
  const harvests = perennialSeasons(crop, variety).flatMap((w): Task[] => {
    const season = nextOccurrence(w, today);
    if (firstHarvest && season.to < firstHarvest) return [];
    const when = { from: later(season.from, firstHarvest ?? season.from), to: season.to };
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
