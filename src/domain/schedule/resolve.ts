/** Turns a crop and a way of growing it into a plan of dated windows. */
import { addDays, daysBetween, monthOf, onYear, yearOf } from '../dates';
import type {
  Crop,
  CropMethod,
  DateWindow,
  FrostDates,
  ISODate,
  Pin,
  Planting,
  StageKey,
} from '../types';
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
  startTimes,
  weeksToTransplant,
  withVariety,
} from './crop';

/** Windows by stage. Each is the range of days on which to do (or to start) that stage. */
export type Plan = Planting['plan'];

/** The stages with a date of their own. Pricking out and hardening off follow the others. */
export type MovableStage = Pin['stage'];

export const isMovable = (stage: StageKey): stage is MovableStage =>
  stage !== 'prickOut' && stage !== 'hardenOff';

/** What the user asked of a crop when they chose a date for it that it would not be ready for. */
export type Lead = Pick<Pin, 'sooner' | 'hardenDays'>;

/** What to store of a plan that somebody has had a hand in. */
export interface StoredPlan {
  plan: Plan;
  /** In the order in which they were set. Every other stage is where the engine puts it. */
  pinned: Pin[];
}

/** Sowing jobs planned from a window longer than this get a slot inside it instead of all of it. */
const SHORT_WINDOW_DAYS = 28;
const SLOT_DAYS = 14;
/**
 * How long young plants can wait in their pots for ground to come free. Unless the crop says, about
 * half as long again as it took to raise them: a fortnight for lettuces and five weeks for leeks.
 */
export const maxHoldDays = (method: CropMethod): number =>
  method.holdDaysMax ?? Math.max(14, Math.round(plantingAgeDays(method) / 2));
/** What is left of a window that closes before it opens: a week in which to try all the same. */
const SHORT_SEASON_DAYS = 6;
const HALF_YEAR_DAYS = 183;
/** A perennial planted up to this long after its season still counts as planted in it. */
const LATE_PLANTING_DAYS = 42;

/** One year's chance to start a crop. */
interface Season {
  /** The days on which the first stage works well. */
  open: DateWindow;
  /** The latest day on which it is still worth doing. */
  last: ISODate;
  /** Here it would be too late to start before it is warm enough to. */
  tooShort: boolean;
}

function seasonIn(choice: CropChoice, frost: FrostDates, year: number): Season {
  const { method } = choice;
  const { sowDates, sowWeeks } = startTimes(choice);
  let open: DateWindow;
  if (sowDates) open = yearlyWindow(sowDates, year);
  else if (sowWeeks) open = weeksWindow(method, sowWeeks, frost, year);
  else open = guessedStart(choice, frost, year);

  const floor = outdoorFloor(choice, frost, year);
  if (method.id === 'plants' && floor && open.from < floor) {
    open = { from: floor, to: later(open.to, addDays(floor, SLOT_DAYS)) };
  }

  let last = writtenLastStart(choice, frost, year);
  if (last && last < open.from) {
    // Either it runs over new year, or the plot's season is over before it can begin.
    last = writtenLastStart(choice, frost, year + 1) as ISODate;
    if (daysBetween(open.from, last) > HALF_YEAR_DAYS) {
      const to = addDays(open.from, SHORT_SEASON_DAYS);
      return { open: { from: open.from, to }, last: to, tooShort: true };
    }
  }
  return {
    open: last ? { from: open.from, to: earlier(open.to, last) } : open,
    last: last ?? open.to,
    tooShort: false,
  };
}

/** For a custom crop that says nothing about when it is sown. */
function guessedStart(choice: CropChoice, frost: FrostDates, year: number): DateWindow {
  const { crop, variety, method } = choice;
  if (method.plantOutWeeks) {
    const out = weeksWindow(method, method.plantOutWeeks, frost, year);
    const lead = isTransplanted(method) ? weeksToTransplant(method) * 7 : 0;
    return { from: addDays(out.from, -lead), to: addDays(out.to, -lead) };
  }
  const { firstSafe, lastGrassSafe } = frostInYear(frost, year);
  const isIndoors = firstStage(method) === 'sowIndoors';
  if (method.id.startsWith('autumn-')) {
    const from = isIndoors ? -49 : -14;
    return { from: addDays(firstSafe, from), to: addDays(firstSafe, from + 42) };
  }
  const isHardy = withVariety(crop, variety).hardiness === 'hardy';
  const from = isIndoors || isHardy ? -42 : 0;
  return { from: addDays(lastGrassSafe, from), to: addDays(lastGrassSafe, from + 42) };
}

/**
 * The last day worth starting on: for a crop that is moved, in time to be planted by its last day.
 * Where a variety has a window of its own, nothing but that and its own last day counts.
 */
function writtenLastStart(choice: CropChoice, frost: FrostDates, year: number): ISODate | null {
  const { method } = choice;
  const times = startTimes(choice);
  const sow = lastDate(times.lastSowDate, times.lastSowWeeks, frost, year);
  if (times !== method) return sow;
  const plant = lastPlantDate(method, frost, year);
  const start = plant && isTransplanted(method) ? addDays(plant, -plantingAgeDays(method)) : plant;
  return sow && start ? earlier(sow, start) : (sow ?? start);
}

/** The latest day in a year for planting out a worthwhile crop. Null when the crop does not say. */
function lastPlantDate(method: CropMethod, frost: FrostDates, year: number): ISODate | null {
  return lastDate(method.lastPlantDate, method.lastPlantWeeks, frost, year);
}

/** The latest day for planting out what was sown on a date. Null when the crop does not say. */
export function plantBy(method: CropMethod, frost: FrostDates, sown: ISODate): ISODate | null {
  const ready = addDays(sown, plantingAgeDays(method));
  const dates = [0, 1].map((n) => lastPlantDate(method, frost, yearOf(ready) + n));
  return dates.find((date) => date !== null && date >= ready) ?? null;
}

function lastDate(
  date: string | undefined,
  weeks: number | undefined,
  frost: FrostDates,
  year: number,
): ISODate | null {
  if (date) return onYear(date, year);
  if (weeks === undefined) return null;
  return addDays(frostInYear(frost, year).firstSafe, weeks * 7);
}

/** The whole period in which the method's first stage works, opening in `year`. */
export function startWindow(choice: CropChoice, frost: FrostDates, year: number): DateWindow {
  return seasonIn(choice, frost, year).open;
}

/** The latest day on which the first stage is still worth doing in the season that opens in `year`. */
export function lastStartDate(choice: CropChoice, frost: FrostDates, year: number): ISODate {
  return seasonIn(choice, frost, year).last;
}

/**
 * True when the plot's frosts leave no time for this way of growing the crop, such as sweetcorn
 * sown outside in a cold valley. Its window is then the first week in which it could be tried.
 */
export function isSeasonTooShort(choice: CropChoice, frost: FrostDates, year: number): boolean {
  return seasonIn(choice, frost, year).tooShort;
}

/** The year whose season a start belongs to: the one open on that day, or else the nearest. */
export function seasonOf(choice: CropChoice, frost: FrostDates, start: ISODate): number {
  const daysAway = (year: number) => {
    const { open, last } = seasonIn(choice, frost, year);
    return start < open.from
      ? daysBetween(start, open.from)
      : Math.max(0, daysBetween(last, start));
  };
  const year = yearOf(start);
  return [year - 1, year + 1].reduce((a, b) => (daysAway(b) < daysAway(a) ? b : a), year);
}

/** The first day in a year on which a crop that frost harms can stand outside. */
function outdoorFloor(choice: CropChoice, frost: FrostDates, year: number): ISODate | null {
  const { hardiness } = withVariety(choice.crop, choice.variety);
  const local = frostInYear(frost, year);
  if (hardiness === 'tender') return later(local.lastSafe, local.lastGrassSafe);
  return hardiness === 'half-hardy' ? local.lastSafe : null;
}

/** Days from sowing until a plant is usually moved to its bed. */
export const plantingAgeDays = (method: CropMethod): number =>
  Math.round(weeksToTransplant(method) * 7);

/** Once plants are ready to go out, there is about this long in which to do it. */
export const PLANTING_DAYS = 7;

/**
 * When plants started in `start` go to their bed: from when the first of them are old enough, and
 * it is safe outside, until a week after the last of them are.
 */
export function plantOutWindow(
  choice: CropChoice,
  start: DateWindow,
  frost: FrostDates,
): DateWindow {
  const { method } = choice;
  const age = plantingAgeDays(method);
  const ready = { from: addDays(start.from, age), to: addDays(start.to, age) };
  const opens = method.plantOutWeeks
    ? weeksWindow(method, method.plantOutWeeks, frost, seasonOf(choice, frost, start.from)).from
    : null;
  let from = ready.from;
  for (const limit of [opens, outdoorFloor(choice, frost, yearOf(ready.from))])
    if (limit) from = later(from, limit);
  const waits = from > ready.from;
  const to = later(
    addDays(ready.to, PLANTING_DAYS),
    addDays(from, waits ? SLOT_DAYS : PLANTING_DAYS),
  );
  const last = plantBy(method, frost, start.to);
  return { from, to: last ? later(from, earlier(to, last)) : to };
}

/** Two weeks after sowing for the quickest seedlings, up to three and a half for the slowest. */
export const prickOutWindow = (sown: DateWindow): DateWindow => ({
  from: addDays(sown.from, 14),
  to: addDays(sown.to, 24),
});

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
      if (isPrickedOut(choice)) plan.prickOut = prickOutWindow(start);
      const lead = hardenOffDays(choice);
      if (lead > 0) {
        plan.hardenOff = { from: addDays(out.from, -lead), to: addDays(out.to, -lead) };
      }
    }
    plan.plantOut = out;
  }
  return { ...plan, ...harvestPlan(choice, plan, frost) };
}

/**
 * The stages from the first harvest on, for a crop started as `starts` says. When the first harvest
 * is known, or was moved by the user, `first` makes the rest follow from that. `lateDays` is by how
 * many days warmth puts it after the library's own, which frost ends all the same.
 */
export function harvestPlan(
  choice: CropChoice,
  starts: Plan,
  frost: FrostDates,
  first?: DateWindow,
  lateDays = 0,
): Plan {
  const { crop } = choice;
  const root = starts.sowIndoors ?? starts.sowDirect ?? starts.plantOut;
  const ground = starts.plantOut ?? starts.sowDirect;
  if (!root || !ground) return {};

  if (isPerennial(crop)) {
    const window = first ?? firstPerennialHarvest(choice, ground.from, frost);
    return window ? { firstHarvest: window } : {};
  }
  const dates = harvestSeason(choice);
  const days = maturityDays(choice);
  const ready = readyWindow(choice, starts, days);
  if (dates) {
    const least = Math.min(LEAST_GROWING_DAYS, days[0]);
    const grown = readyWindow(choice, starts, [least, least]);
    const usual = firstReady(choice, frost, seasonOf(choice, frost, root.from));
    const season = seasonAfter(dates, usual, grown.from);
    if (crop.category === 'green-manure') return { clear: season };
    return withClearing(seasonalHarvest(choice, season, grown, first));
  }
  if (crop.category === 'green-manure') return { clear: ready };

  const { durationDays } = crop.harvest;
  let begin = first ?? { from: addDays(ready.from, lateDays), to: addDays(ready.to, lateDays) };
  let end = { from: addDays(begin.from, durationDays), to: addDays(begin.to, durationDays) };
  if (withVariety(crop, choice.variety).hardiness === 'tender') {
    // Frost ends it, even before there is anything to pick: see `cropsBeforeFrost`.
    const frostDay = firstFrostAfter(ground.from, frost);
    const beforeFrost = ({ from, to }: DateWindow) => ({
      from: earlier(from, frostDay),
      to: earlier(to, frostDay),
    });
    begin = first ?? beforeFrost(begin);
    end = beforeFrost(end);
    // It was picked after the usual date of the first frost, so that one was late.
    end = { from: later(end.from, begin.from), to: later(end.to, begin.to) };
  }
  return withClearing({ firstHarvest: begin, lastHarvest: end });
}

type Harvests = Required<Pick<Plan, 'firstHarvest' | 'lastHarvest'>>;

/** The bed is cleared within about a week of the last harvest, whenever that turns out to be. */
export const clearingAfter = (lastHarvest: DateWindow): DateWindow => ({
  from: lastHarvest.from,
  to: addDays(lastHarvest.to, 7),
});

const withClearing = (harvests: Harvests): Plan => ({
  ...harvests,
  clear: clearingAfter(harvests.lastHarvest),
});

/** Even a plant that is old for its pot needs this long in the ground before it crops. */
const LEAST_DAYS_IN_GROUND = 14;

/** When a crop has had the days it needs, from the earliest start to the latest. */
function readyWindow(
  choice: CropChoice,
  starts: Plan,
  [soonest, slowest]: readonly [number, number],
): DateWindow {
  const stage = maturityStage(choice.crop, starts) ?? 'plantOut';
  const counted = starts[stage] as DateWindow;
  const out = starts.plantOut;
  if (stage === 'plantOut' || !out) {
    return { from: addDays(counted.from, soonest), to: addDays(counted.to, slowest) };
  }
  const age = plantingAgeDays(choice.method);
  return {
    from: readyAfterMoving(counted.from, out.from, age, soonest),
    to: readyAfterMoving(counted.to, out.to, age, slowest),
  };
}

/**
 * Days to harvest from sowing suppose that the plant moves to its bed at the usual age. Time held
 * in a pot beyond that counts for half, so a crop planted late is late, but not by as much.
 */
function readyAfterMoving(
  sown: ISODate,
  planted: ISODate,
  ageDays: number,
  maturity: number,
): ISODate {
  const usual = addDays(sown, ageDays);
  const remaining = Math.max(LEAST_DAYS_IN_GROUND, maturity - ageDays);
  const held = Math.min(remaining, Math.max(0, daysBetween(usual, planted)));
  return addDays(later(usual, planted), remaining - Math.round(held / 2));
}

/** The first day after a date on which an autumn frost is likely enough to plan for. */
export function firstFrostAfter(date: ISODate, frost: FrostDates): ISODate {
  const year = yearOf(date);
  const candidates = [year - 1, year, year + 1].map((y) => frostInYear(frost, y).firstSafe);
  return candidates.find((d) => d > date) ?? addDays(date, 365);
}

/** What days to maturity count from: the stage the crop names, or else whatever came first. */
export function maturityStage(
  crop: Crop,
  plan: Plan,
): 'sowIndoors' | 'sowDirect' | 'plantOut' | null {
  return crop.maturityFrom === 'transplant' && plan.plantOut ? 'plantOut' : rootStage(plan);
}

/** A crop that the season brings on still needs about this long before there is much to pick. */
const LEAST_GROWING_DAYS = 60;

/** Days that must be left of a harvest season for it to be worth picking in. */
const enoughOf = ({ from, to }: DateWindow) => Math.min(14, daysBetween(from, to) / 4);

/**
 * A way of growing with a harvest season of its own can be a good deal quicker than the crop at
 * large, as spring-planted garlic is. Its days to maturity then only tell one year from the next.
 */
const QUICKEST_SHARE = 0.6;

/** When the start window of `year` opens, and when what was started that day might be ready. */
function firstReady(choice: CropChoice, frost: FrostDates, year: number) {
  const { crop, method } = choice;
  const opened = startWindow(choice, frost, year).from;
  const inPots =
    crop.maturityFrom === 'transplant' && isTransplanted(method)
      ? weeksToTransplant(method) * 7
      : 0;
  const growing = maturityDays(choice)[0] * QUICKEST_SHARE;
  return { opened, ready: addDays(opened, Math.round(inPots + growing)) };
}

/**
 * The yearly season in which a start is picked: the first to open after that start's own window
 * does, and to be open still when a crop from it is ready. A crop started late is picked late in
 * that same season, unless hardly any of it is left by the time there is something to pick.
 */
function seasonAfter(
  dates: readonly [string, string],
  { opened, ready }: ReturnType<typeof firstReady>,
  grown: ISODate,
): DateWindow {
  for (let year = yearOf(opened); ; year++) {
    const season = yearlyWindow(dates, year);
    const left = daysBetween(later(ready, grown), season.to);
    if (season.from >= opened && left >= enoughOf(season)) return season;
  }
}

function seasonalHarvest(
  choice: CropChoice,
  season: DateWindow,
  grown: DateWindow,
  first?: DateWindow,
): Harvests {
  const length = daysBetween(season.from, season.to);
  const cropping = Math.min(choice.crop.harvest.durationDays, length);
  // Never less than a week of doubt about when it starts, however long it then crops.
  const doubt = Math.min(length, Math.max(7, length - cropping));
  const inSeason = (date: ISODate) => earlier(date, season.to);
  const from = later(season.from, inSeason(grown.from));
  const begin = first ?? { from, to: later(addDays(season.from, doubt), inSeason(grown.to)) };
  const end = later(addDays(season.from, Math.max(cropping, doubt)), begin.from);
  return { firstHarvest: begin, lastHarvest: { from: end, to: later(season.to, end) } };
}

/** The first yearly harvest once a perennial has had the years it needs to settle. */
export function firstPerennialHarvest(
  choice: CropChoice,
  planted: ISODate,
  frost: FrostDates,
): DateWindow | null {
  const { crop, variety } = choice;
  const seasons = perennialSeasons(crop, variety);
  if (!crop.perennial || seasons.length === 0) return null;
  // Everything planted in one season comes into crop together, whichever end of it that was.
  const { open, last } = seasonIn(choice, frost, seasonOf(choice, frost, planted));
  const isInSeason = open.from <= planted && planted <= addDays(last, LATE_PLANTING_DAYS);
  // Two months of grace, so that a crop planted in August still fruits "a year later" in June.
  const settling = Math.max(0, crop.perennial.yearsToFirstHarvest * 365 - 60);
  const earliest = addDays(isInSeason ? open.from : planted, settling);
  // A herb that is cut in its first year still has to grow first.
  const grown = addDays(planted, Math.min(LEAST_GROWING_DAYS, maturityDays(choice)[0]));
  const found = [0, 1, 2]
    .flatMap((n) => seasons.map((w) => yearlyWindow(w, yearOf(earliest) + n)))
    .sort((a, b) => a.from.localeCompare(b.from))
    .find((w) => w.from >= earliest && daysBetween(grown, w.to) >= enoughOf(w));
  return found ? { from: later(found.from, grown), to: found.to } : null;
}

/**
 * The calendar for one way of growing a crop: every window at its widest, for the season whose
 * first stage opens in `year`. For a new planting use `nextPlan`, which picks a slot.
 */
export function resolveMethod(choice: CropChoice, frost: FrostDates, year: number): Plan {
  const { method } = choice;
  const start = startWindow(choice, frost, year);
  // The time for planting out in the library goes with the time for sowing there. A variety with a
  // sowing time of its own is planted out when it is old enough.
  if (!isTransplanted(method) || !method.plantOutWeeks || startTimes(choice) !== method) {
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
    const { open, last } = seasonIn(choice, frost, year);
    if (last < from) continue;
    const start = later(open.from, from);
    const isShort = daysBetween(start, open.to) <= SHORT_WINDOW_DAYS && start <= open.to;
    const end = isShort ? open.to : earlier(addDays(start, slotDays), last);
    return { from: start, to: later(start, end) };
  }
}

/** Ground between two crops. */
export interface Gap {
  from: ISODate;
  /** The day it could be free if the crop before it were hurried out (`GroundPeriod.soonest`). */
  soonest?: ISODate | null | undefined;
  /** Null = nothing is planned after it. */
  to: ISODate | null;
}

/** Planting out is pinned, because it goes by the ground and not by the plants. */
export interface GapPlan extends StoredPlan {
  /** The day by which the crop before has to make way, when that is sooner than it would. */
  clearBy: ISODate | null;
  /** Days that the youngest plants wait in pots, past planting age, for the ground to come free. */
  holdDays: number;
  /** Days that the ground lies empty before this crop goes in. */
  idleDays: number;
  /** About how many days the crop needs beyond the end of the gap. Zero when it fits. */
  overrunDays: number;
}

/** Bare ground for longer than this is worth hurrying the crop before it for. */
const LONG_IDLE_DAYS = 28;

/**
 * Fits a crop into a gap, starting plants early enough to be ready when the ground comes free:
 * "leeks after first early potatoes". When it would come free too late, but clearing the crop before
 * it sooner would do, the plan is for that. Null when the crop cannot go in, or could not be picked,
 * within the gap.
 */
export function planForGap(
  choice: CropChoice,
  frost: FrostDates,
  gap: Gap,
  today: ISODate,
): GapPlan | null {
  const fit = fitFrom(choice, frost, gap.from, gap.to, today);
  if (!gap.soonest || gap.soonest >= gap.from || (fit && fit.idleDays <= LONG_IDLE_DAYS)) {
    return fit;
  }
  const hurried = fitFrom(choice, frost, gap.soonest, gap.to, today);
  if (!hurried || hurried.idleDays > LONG_IDLE_DAYS) return fit;
  const ground = hurried.plan.plantOut ?? hurried.plan.sowDirect;
  return { ...hurried, clearBy: ground ? earlier(ground.from, gap.from) : gap.soonest };
}

function fitFrom(
  choice: CropChoice,
  frost: FrostDates,
  freeFrom: ISODate,
  freeTo: ISODate | null,
  today: ISODate,
): GapPlan | null {
  const { method } = choice;
  const free = later(freeFrom, today);
  const lead = isTransplanted(method) ? plantingAgeDays(method) : 0;
  const ideal = later(addDays(free, -lead), today);

  let start = nextStart(choice, frost, ideal, SLOT_DAYS);
  let out: DateWindow | undefined;
  let holdDays = 0;
  if (lead > 0) {
    // Sowing may close before the ideal day. Then sow at the last moment, and let the plants wait.
    const held = lastSowingToHold(choice, frost, ideal);
    if (held && held >= today && start.from > ideal) {
      start = { from: later(addDays(held, -7), today), to: held };
      holdDays = daysBetween(addDays(held, lead), free);
    }
  }
  const natural = planFrom(choice, start, frost);
  if (lead > 0 && natural.plantOut && natural.plantOut.from < free) {
    out = { from: free, to: later(natural.plantOut.to, addDays(free, 7)) };
  }
  const plan = out ? planFrom(choice, start, frost, out) : natural;

  const ground = plan.plantOut ?? plan.sowDirect;
  if (!ground) return null;
  const last = lead > 0 ? plantBy(method, frost, start.from) : null;
  if (last && ground.from > last) return null;
  if (freeTo !== null) {
    const picked = plan.firstHarvest ?? plan.clear;
    if (ground.from > freeTo || !picked || picked.from > freeTo) return null;
  }
  if (!cropsBeforeFrost(choice, plan, frost)) return null;
  const end = plan.clear && midpoint(plan.clear);
  return {
    plan,
    pinned: lead > 0 ? [{ stage: 'plantOut', sooner: 0, start: start.from }] : [],
    clearBy: null,
    holdDays,
    idleDays: Math.max(0, daysBetween(free, ground.from)),
    overrunDays:
      freeTo === null ? 0 : end === undefined ? Infinity : Math.max(0, daysBetween(freeTo, end)),
  };
}

/** The last day for sowing plants that are to wait for the ground, or null if they could not. */
function lastSowingToHold(choice: CropChoice, frost: FrostDates, ideal: ISODate): ISODate | null {
  const years = [yearOf(ideal), yearOf(ideal) - 1];
  const last = years.map((y) => lastStartDate(choice, frost, y)).find((date) => date < ideal);
  return last && daysBetween(last, ideal) <= maxHoldDays(choice.method) ? last : null;
}

/** The middle of a window: when something will probably happen. */
export const midpoint = ({ from, to }: DateWindow): ISODate =>
  addDays(from, Math.floor(daysBetween(from, to) / 2));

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
