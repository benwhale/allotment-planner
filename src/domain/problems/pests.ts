/** When to put a cover on against the pests that fly in, and when it can come off again. */
import { addDays, onYear, yearOf } from '../dates';
import { expectationOf, isPerennial } from '../schedule';
import type { Placed } from '../tasks';
import type { DateWindow, ISODate, Problem } from '../types';
import { isUpOn, isWorthCovering, timeUp } from './hosts';

/** The pests that insect mesh keeps off, and that are worth it. */
const KEPT_OFF: ReadonlySet<string> = new Set([
  'allium-leaf-miner',
  'cabbage-caterpillars',
  'cabbage-root-fly',
  'carrot-fly',
  'celery-leaf-miner',
  'leek-moth',
  'pea-moth',
]);

/** Nobody takes a cover off for less than this. */
const SHORT_GAP_DAYS = 21;
/** Time to get the mesh out before the pest is about. */
const AHEAD_DAYS = 7;
/** For how long it is worth saying that the cover can come off. */
const COMES_OFF_DAYS = 14;

/** Peas flower from about five weeks before the first picking until three before the last. */
const PEA_FLOWERS = { beforeFirst: 35, beforeLast: 21 };

/** Dates between which a crop is better covered, and the pests that are about then. */
export interface CoverSeason extends DateWindow {
  pests: { problem: Problem; window: DateWindow }[];
}

/** The times of the year at which a crop is better covered, whenever it was planted. */
export function coverSeasons(
  crop: Placed['ctx']['crop'],
  problems: readonly Problem[],
  year: number,
): CoverSeason[] {
  const windows = problems
    .filter((problem) => KEPT_OFF.has(problem.id) && isWorthCovering(problem, crop))
    .flatMap((problem) =>
      (problem.riskWindows ?? []).map(([from, to]) => ({
        problem,
        window: { from: onYear(from, year), to: onYear(to, year) },
      })),
    )
    .sort((a, b) => a.window.from.localeCompare(b.window.from));
  const seasons: CoverSeason[] = [];
  for (const pest of windows) {
    const { from, to } = pest.window;
    const last = seasons.at(-1);
    if (last && from <= addDays(last.to, SHORT_GAP_DAYS)) {
      last.pests.push(pest);
      if (to > last.to) last.to = to;
    } else seasons.push({ from, to, pests: [pest] });
  }
  return seasons;
}

export interface CoverAdvice {
  what: 'cover' | 'uncover';
  season: CoverSeason;
  placed: Placed;
  /** When this planting is at risk: the part of the season that it is there for. */
  atRisk: DateWindow;
}

/** What to do now about the cover of one planting. Whether it was done already is not known here. */
export function coverAdvice(
  placed: Placed,
  problems: readonly Problem[],
  today: ISODate,
): CoverAdvice | null {
  if (!isUpSoon(placed, today)) return null;
  for (const season of coverSeasons(placed.ctx.crop, problems, yearOf(today))) {
    const atRisk = exposure(placed, season);
    if (!atRisk) continue;
    if (today >= addDays(atRisk.from, -AHEAD_DAYS) && today <= atRisk.to) {
      return { what: 'cover', season, placed, atRisk };
    }
    // Whatever is picked by then is out from under its cover anyway.
    const isStillThere = atRisk.to === season.to;
    if (isStillThere && today > season.to && today <= addDays(season.to, COMES_OFF_DAYS)) {
      return { what: 'uncover', season, placed, atRisk };
    }
  }
  return null;
}

/** Whether it is better covered now, or will be before it is worth taking the cover off. */
export const needsCover = (placed: Placed, problems: readonly Problem[], today: ISODate): boolean =>
  coverSeasons(placed.ctx.crop, problems, yearOf(today)).some((season) => {
    const atRisk = exposure(placed, season);
    if (!atRisk || atRisk.to < today || atRisk.from > addDays(today, SHORT_GAP_DAYS)) return false;
    return isUpOn(placed, atRisk.from > today ? atRisk.from : today);
  });

/** Sown or planted, and up by the time that a cover would be put on. */
const isUpSoon = (placed: Placed, today: ISODate) => isUpOn(placed, addDays(today, AHEAD_DAYS));

function exposure(placed: Placed, season: CoverSeason): DateWindow | null {
  const up = season.pests.every(({ problem }) => problem.id === 'pea-moth')
    ? inFlower(placed)
    : timeUp(placed);
  const stays = isPerennial(placed.ctx.crop);
  const from = up.from && up.from > season.from ? up.from : season.from;
  const to = !stays && up.to && up.to < season.to ? up.to : season.to;
  return from <= to ? { from, to } : null;
}

/** The pea moth lays its eggs on plants in flower, and leaves the others alone. */
function inFlower(placed: Placed): ReturnType<typeof timeUp> {
  const e = expectationOf(placed.planting, placed.ctx);
  const first = e.get('firstHarvest')?.expected.from;
  const last = e.get('lastHarvest')?.expected.to;
  if (!first || !last) return timeUp(placed);
  return {
    from: addDays(first, -PEA_FLOWERS.beforeFirst),
    to: addDays(last, -PEA_FLOWERS.beforeLast),
  };
}
