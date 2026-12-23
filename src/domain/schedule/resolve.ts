/** Turns a crop and a way of growing it into a plan of dated windows. */
import { addDays, daysBetween, monthOf, onYear, yearOf } from '../dates';
import type { Crop, CropMethod, DateWindow, FrostDates, ISODate, Planting } from '../types';
import { earlier, frostInYear, later, referenceFrost, weeksWindow, yearlyWindow } from './anchors';
import {
  type CropChoice,
  firstStage,
  hardenOffDays,
  harvestSeason,
  isPerennial,
  isPrickedOut,
  isTransplanted,
  maturityDays,
  perennialSeasons,
  rootStage,
  weeksToTransplant,
  withVariety,
} from './crop';

/** Windows by stage. Each is the range of days on which to do (or to start) that stage. */
export type Plan = Planting['plan'];

/** Sowing jobs planned from a window longer than this get a slot inside it instead of all of it. */
const SHORT_WINDOW_DAYS = 28;
const SLOT_DAYS = 14;
/** How long young plants can wait in their pots for ground to come free. */
const MAX_HOLD_DAYS = 28;

/** The whole period in which the method's first stage works, opening in `year`. */
export function startWindow(choice: CropChoice, frost: FrostDates, year: number): DateWindow {
  const { method } = choice;
  let open: DateWindow;
  if (method.sowDates) open = yearlyWindow(method.sowDates, year);
  else if (method.sowWeeks) open = weeksWindow(method, method.sowWeeks, frost, year);
  else open = guessedStart(choice, frost, year);

  const floor = outdoorFloor(choice, frost, year);
  if (method.id === 'plants' && floor && open.from < floor) {
    open = { from: floor, to: later(open.to, addDays(floor, SLOT_DAYS)) };
  }
  const explicit = explicitLastStart(method, frost, year, open.from);
  return explicit ? { from: open.from, to: earlier(open.to, explicit) } : open;
}

/** For a custom crop that says nothing about when it is sown. */
function guessedStart(choice: CropChoice, frost: FrostDates, year: number): DateWindow {
  const { crop, variety, method } = choice;
  if (method.plantOutWeeks) {
    const out = weeksWindow(method, method.plantOutWeeks, frost, year);
    const lead = isTransplanted(method) ? weeksToTransplant(method) * 7 : 0;
    return { from: addDays(out.from, -lead), to: addDays(out.to, -lead) };
  }
  const { lastSafe } = frostInYear(frost, year);
  const hardy = withVariety(crop, variety).hardiness === 'hardy';
  const from = firstStage(method) === 'sowIndoors' || hardy ? -42 : 0;
  return { from: addDays(lastSafe, from), to: addDays(lastSafe, from + 42) };
}

function explicitLastStart(
  method: CropMethod,
  frost: FrostDates,
  year: number,
  notBefore: ISODate,
): ISODate | null {
  const inYear = (y: number): ISODate | null => {
    if (method.lastSowDate) return onYear(method.lastSowDate, y);
    if (method.lastSowWeeks !== undefined) {
      return addDays(frostInYear(frost, y).firstMedian, method.lastSowWeeks * 7);
    }
    return null;
  };
  const last = inYear(year);
  return last && last < notBefore ? inYear(year + 1) : last;
}

/** The latest day on which the first stage is still worth doing in the season that opens in `year`. */
export function lastStartDate(choice: CropChoice, frost: FrostDates, year: number): ISODate {
  const open = startWindow(choice, frost, year);
  return explicitLastStart(choice.method, frost, year, open.from) ?? open.to;
}

/** The first day in a year on which a crop that frost harms can stand outside. */
function outdoorFloor(choice: CropChoice, frost: FrostDates, year: number): ISODate | null {
  const { hardiness } = withVariety(choice.crop, choice.variety);
  const local = frostInYear(frost, year);
  if (hardiness === 'tender') return later(local.lastSafe, local.lastGrassSafe);
  return hardiness === 'half-hardy' ? local.lastSafe : null;
}

/** When plants started in `start` go to their bed. */
function plantOutWindow(choice: CropChoice, start: DateWindow, frost: FrostDates): DateWindow {
  const { method } = choice;
  const age = Math.round(weeksToTransplant(method) * 7);
  const ready = { from: addDays(start.from, age), to: addDays(start.to, age) };
  const year = yearOf(ready.from);
  const opens = method.plantOutWeeks
    ? weeksWindow(method, method.plantOutWeeks, frost, yearOf(start.from)).from
    : null;
  let from = ready.from;
  for (const limit of [opens, outdoorFloor(choice, frost, year)])
    if (limit) from = later(from, limit);
  const waits = from > ready.from;
  return { from, to: later(ready.to, addDays(from, waits ? 14 : 7)) };
}

/** The plan for a first stage that falls in `start`. */
export function planFrom(
  choice: CropChoice,
  start: DateWindow,
  frost: FrostDates,
  plantOut?: DateWindow,
): Plan {
  const { method } = choice;
  const plan: Plan = { [firstStage(method)]: start };
  if (isTransplanted(method)) {
    const out = plantOut ?? plantOutWindow(choice, start, frost);
    if (firstStage(method) === 'sowIndoors') {
      if (isPrickedOut(choice)) {
        plan.prickOut = { from: addDays(start.from, 14), to: addDays(start.to, 24) };
      }
      const lead = hardenOffDays(choice);
      if (lead > 0) {
        plan.hardenOff = { from: addDays(out.from, -lead), to: addDays(out.to, -lead) };
      }
    }
    plan.plantOut = out;
  }
  return { ...plan, ...harvestPlan(choice, plan, frost) };
}

/** The stages from the first harvest on, for a crop started as `plan` says. */
export function harvestPlan(choice: CropChoice, plan: Plan, frost: FrostDates): Plan {
  const { crop } = choice;
  const ground = plan.plantOut ?? plan.sowDirect;
  if (!ground) return {};

  if (isPerennial(crop)) {
    const first = firstPerennialHarvest(choice, ground.from);
    return first ? { firstHarvest: first } : {};
  }
  const base = plan[maturityStage(crop, plan) ?? 'plantOut'] ?? ground;
  const [lo, hi] = maturityDays(choice);
  const ready = { from: addDays(base.from, lo), to: addDays(base.to, hi) };
  if (crop.category === 'green-manure') return { clear: ready };

  const season = harvestSeason(choice);
  if (season) return seasonalHarvest(crop.harvest.durationDays, season, base.from);

  const { durationDays } = crop.harvest;
  let first = ready;
  let last = { from: addDays(first.from, durationDays), to: addDays(first.to, durationDays) };
  const frostDay = firstFrostAfter(ground.from, frost);
  if (withVariety(crop, choice.variety).hardiness === 'tender' && first.from < frostDay) {
    first = { from: first.from, to: earlier(first.to, frostDay) };
    last = { from: earlier(last.from, frostDay), to: earlier(last.to, frostDay) };
  }
  return { firstHarvest: first, lastHarvest: last, clear: afterLast(last) };
}

const afterLast = (last: DateWindow): DateWindow => ({ from: last.to, to: addDays(last.to, 7) });

/** The first autumn frost to come after a date. */
export function firstFrostAfter(date: ISODate, frost: FrostDates): ISODate {
  const year = yearOf(date);
  const candidates = [year - 1, year, year + 1].map((y) => frostInYear(frost, y).firstMedian);
  return candidates.find((d) => d > date) ?? addDays(date, 365);
}

/** What days to maturity count from: the stage the crop names, or else whatever came first. */
export function maturityStage(
  crop: Crop,
  plan: Plan,
): 'sowIndoors' | 'sowDirect' | 'plantOut' | null {
  return crop.maturityFrom === 'transplant' && plan.plantOut ? 'plantOut' : rootStage(plan);
}

/** A crop that the season brings on still needs about this long to be worth picking. */
const LEAST_GROWING_DAYS = 60;

/** The first such season to open after the crop was started. */
function seasonalHarvest(
  durationDays: number,
  dates: readonly [string, string],
  started: ISODate,
): Plan {
  const earliest = addDays(started, LEAST_GROWING_DAYS);
  const season = [0, 1, 2]
    .map((n) => yearlyWindow(dates, yearOf(started) + n))
    .find(({ from }) => from >= earliest) as DateWindow;
  const length = daysBetween(season.from, season.to);
  const cropping = Math.min(durationDays, length);
  // Never less than a week of doubt about when it starts, however long it then crops.
  const doubt = Math.min(length, Math.max(7, length - cropping));
  const last = { from: addDays(season.from, Math.max(cropping, doubt)), to: season.to };
  return {
    firstHarvest: { from: season.from, to: addDays(season.from, doubt) },
    lastHarvest: last,
    clear: afterLast(last),
  };
}

/** The first yearly harvest once a perennial has had the years it needs to settle. */
export function firstPerennialHarvest(choice: CropChoice, planted: ISODate): DateWindow | null {
  const { crop, variety } = choice;
  const seasons = perennialSeasons(crop, variety);
  if (!crop.perennial || seasons.length === 0) return null;
  // Four months of grace, so that a crop planted in August still fruits "a year later" in June.
  const earliest = addDays(planted, Math.max(0, crop.perennial.yearsToFirstHarvest * 365 - 120));
  const windows = [0, 1].flatMap((n) => seasons.map((w) => yearlyWindow(w, yearOf(earliest) + n)));
  return windows.sort((a, b) => (a.from < b.from ? -1 : 1)).find((w) => w.from >= earliest) ?? null;
}

/**
 * The calendar for one way of growing a crop: every window at its widest, for the season whose
 * first stage opens in `year`. For a new planting use `nextPlan`, which picks a slot.
 */
export function resolveMethod(choice: CropChoice, frost: FrostDates, year: number): Plan {
  const { method } = choice;
  const start = startWindow(choice, frost, year);
  if (!isTransplanted(method) || !method.plantOutWeeks) {
    return planFrom(choice, start, frost);
  }
  const written = weeksWindow(method, method.plantOutWeeks, frost, year);
  const floor = outdoorFloor(choice, frost, yearOf(written.from));
  const from = floor && monthOf(written.from) < 8 ? later(written.from, floor) : written.from;
  return planFrom(choice, start, frost, { from, to: later(written.to, addDays(from, 7)) });
}

export interface NextPlanOptions {
  /** Length of the slot to plan in, when the whole window is longer than about a month. */
  slotDays?: number;
}

/** The plan for a planting whose first stage happens at the next chance on or after `from`. */
export function nextPlan(
  choice: CropChoice,
  frost: FrostDates,
  from: ISODate,
  { slotDays = SLOT_DAYS }: NextPlanOptions = {},
): Plan {
  const slot = nextStart(choice, frost, from, slotDays);
  return planFrom(choice, slot, frost);
}

function nextStart(
  choice: CropChoice,
  frost: FrostDates,
  from: ISODate,
  slotDays: number,
): DateWindow {
  for (let year = yearOf(from) - 1; ; year++) {
    const open = startWindow(choice, frost, year);
    const last = lastStartDate(choice, frost, year);
    if (last < from) continue;
    const start = later(open.from, from);
    const isShort = daysBetween(start, open.to) <= SHORT_WINDOW_DAYS && start <= open.to;
    const end = isShort ? open.to : earlier(addDays(start, slotDays), last);
    return { from: start, to: later(start, end) };
  }
}

export interface GapPlan {
  plan: Plan;
  /** Days that young plants wait in pots because the ground is not free yet. */
  holdDays: number;
  /** Days that the ground lies empty before this crop goes in. */
  idleDays: number;
  /** Days that the crop needs beyond the end of the gap. Zero when it fits. */
  overrunDays: number;
}

/**
 * Fits a crop into ground that is free from one date to another (null = for good), starting plants
 * early enough to be ready when it comes free: "leeks after first early potatoes". Null when the
 * crop cannot go in, or could not be picked, within the gap.
 */
export function planForGap(
  choice: CropChoice,
  frost: FrostDates,
  gap: { from: ISODate; to: ISODate | null },
  today: ISODate,
): GapPlan | null {
  const free = later(gap.from, today);
  const lead = isTransplanted(choice.method) ? Math.round(weeksToTransplant(choice.method) * 7) : 0;
  const ideal = later(addDays(free, -lead), today);

  // Started a little early and held in pots, when sowing closes before the ideal day.
  let start: DateWindow | null = null;
  if (lead > 0) {
    for (const year of [yearOf(ideal) - 1, yearOf(ideal)]) {
      const last = lastStartDate(choice, frost, year);
      const held = daysBetween(last, ideal);
      if (held > 0 && held <= MAX_HOLD_DAYS && last >= today) {
        start = { from: later(addDays(last, -7), today), to: last };
      }
    }
  }
  start ??= nextStart(choice, frost, ideal, SLOT_DAYS);

  let plan = planFrom(choice, start, frost);
  let holdDays = 0;
  if (plan.plantOut && lead > 0 && plan.plantOut.from < free) {
    holdDays = daysBetween(plan.plantOut.from, free);
    const out = { from: free, to: later(plan.plantOut.to, addDays(free, 7)) };
    plan = planFrom(choice, start, frost, out);
  }
  const ground = plan.plantOut ?? plan.sowDirect;
  if (!ground) return null;
  if (gap.to !== null) {
    const picked = plan.firstHarvest ?? plan.clear;
    if (ground.from > gap.to || !picked || picked.from > gap.to) return null;
  }
  if (!cropsBeforeFrost(choice, plan, frost)) return null;
  const end = plan.clear?.to;
  return {
    plan,
    holdDays,
    idleDays: Math.max(0, daysBetween(free, ground.from)),
    overrunDays:
      gap.to === null ? 0 : end === undefined ? Infinity : Math.max(0, daysBetween(gap.to, end)),
  };
}

/** False when a tender crop would meet the first autumn frost before it gives anything. */
export function cropsBeforeFrost(choice: CropChoice, plan: Plan, frost: FrostDates): boolean {
  const { hardiness } = withVariety(choice.crop, choice.variety);
  const ground = plan.plantOut ?? plan.sowDirect;
  if (hardiness !== 'tender' || !ground || !plan.firstHarvest || isPerennial(choice.crop)) {
    return true;
  }
  return plan.firstHarvest.from < firstFrostAfter(ground.from, frost);
}

/** The harvest year a plan belongs to, for `Planting.seasonYear`. */
export function seasonYearOf(plan: Plan): number | null {
  const open =
    plan.firstHarvest ?? plan.clear ?? plan.plantOut ?? plan.sowDirect ?? plan.sowIndoors;
  return open ? yearOf(open.from) : null;
}

/** Frost dates to plan with, whether or not the plot's own have loaded. */
export function frostOr(frost: FrostDates | undefined, date: ISODate): FrostDates {
  return frost ?? referenceFrost(yearOf(date));
}
