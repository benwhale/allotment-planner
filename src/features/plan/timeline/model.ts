/** Everything that grows on the plot in a year, as rows with bars. */
import { daysBetween, yearOf } from '@/domain/dates';
import { type Foreseen, forecastInShort, type PlotForecasts, statusWords } from '@/domain/forecast';
import { type KeptFor, keptFor } from '@/domain/grow-list/beds';
import { treesIn } from '@/domain/influences';
import { formatRange } from '@/domain/reasons/format';
import { isOnlyAYear } from '@/domain/rotation';
import {
  expectationOf,
  isPerennial,
  perennialSeasons,
  phasesOf,
  statusOf,
  titleOf,
  treeSeason,
  yearlyWindow,
} from '@/domain/schedule';
import type { Bed, Crop, DateWindow, HarvestForecast, ISODate, Tree } from '@/domain/types';
import type { YearSpan } from '@/ui/YearTrack';

export interface TimelineRow {
  kind: 'planting' | 'tree';
  id: string;
  crop: Crop;
  title: string;
  /** How it is doing, in the same words as in the sheet of its bed. */
  words: string;
  /** What it does in the year, for the bars. */
  spans: YearSpan[];
}

export interface TimelineGroup {
  /** Null for what stands in no bed. */
  bed: Bed | null;
  rows: TimelineRow[];
}

export interface TimelineInput {
  forecasts: PlotForecasts;
  beds: readonly Bed[];
  trees: readonly Tree[];
  cropOf: (id: string) => Crop | undefined;
  today: ISODate;
}

export interface Timeline {
  groups: TimelineGroup[];
  /** Beds for any crop that have nothing in that year. */
  empty: Bed[];
}

const yearWindow = (year: number) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

/** Whether a stretch of time shows in a year. One that ends on 1 January does not, unless it is that day. */
const isIn = ({ from, to }: Pick<YearSpan, 'from' | 'to'>, year: number): boolean => {
  const first = `${year}-01-01`;
  return (from ?? '') <= `${year}-12-31` && (to === null || to > first || from === first);
};

/**
 * The bars of a planting. The harvest that is planned stands beside the one that is expected as soon
 * as it has been started, so that any drift shows. Until then there is only the plan.
 */
export function spansOf(one: Foreseen, year: number): YearSpan[] {
  const { planting, ctx, forecast } = one;
  const { raised, inBed, picked } = phasesOf(planting, ctx, yearWindow(year));
  const isPlanned = statusOf(planting, ctx.today, ctx.crop, ctx.variety) === 'planned';
  const coming = isPlanned ? null : comingHarvest(forecast);
  const harvests = coming ? harvestsOf(one, picked, coming) : picked;
  const last = harvests
    .map(({ to }) => to)
    .sort()
    .at(-1);
  const spans: YearSpan[] = [];
  if (raised && raised.from < raised.to) spans.push({ look: 'raised', isPlanned, ...raised });
  if (inBed) {
    // It stays for as long as there is something to pick.
    const to = inBed.to && coming && last && last > inBed.to ? last : inBed.to;
    spans.push({ look: 'ground', isPlanned, from: inBed.from, to });
  }
  spans.push(...harvests.map((w): YearSpan => ({ look: 'harvest', isPlanned, ...w })));
  const shown = spans.filter((span) => isIn(span, year));
  const plan = isPlanned || shown.length === 0 ? null : plannedHarvest(planting, ctx.crop);
  // Under the real one, and never alone: what has failed or gone has no harvest to compare it with.
  if (!plan || !harvests.some((w) => isIn(w, year)) || !isIn(plan, year)) return shown;
  const at = shown.findIndex(({ look }) => look === 'harvest');
  return shown.toSpliced(at, 0, { look: 'harvest', isPlanned: true, ...plan });
}

/** Two windows of one yearly season begin closer together than this. */
const SAME_SEASON_DAYS = 183;

/** The forecast for the season that it speaks of, and the usual or logged days for the others. */
function harvestsOf(
  { planting, ctx, signs }: Foreseen,
  picked: readonly DateWindow[],
  coming: DateWindow,
): DateWindow[] {
  // The words go by both of its seasons too, once chard is to be cut again in spring.
  if (!isPerennial(ctx.crop)) return picked.length > 1 ? [...picked] : [coming];
  const lasts = signs.harvests.filter(({ final }) => final).map(({ date }) => date);
  const ends = [...lasts, planting.actual.lastHarvest].filter((day) => day !== undefined).sort();
  const seasons = picked
    .filter(({ from }) => Math.abs(daysBetween(from, coming.from)) > SAME_SEASON_DAYS)
    .map(({ from, to }) => ({
      from,
      to: ends.find((day) => from <= day && day <= to) ?? to,
    }));
  return [...seasons, coming];
}

function plannedHarvest({ plan }: Foreseen['planting'], crop: Crop): DateWindow | null {
  const { firstHarvest: first, lastHarvest, clear } = plan;
  const to = lastHarvest?.to ?? clear?.to;
  return first && to && !isPerennial(crop) ? { from: first.from, to } : null;
}

/** From the first day that it may be ready, or was picked this season, to the last one expected. */
function comingHarvest(forecast: HarvestForecast | null): DateWindow | null {
  if (!forecast) return null;
  const { firstHarvest, lastHarvest } = forecast;
  return firstHarvest.from <= lastHarvest.to
    ? { from: firstHarvest.from, to: lastHarvest.to }
    : null;
}

function plantingRow(one: Foreseen, year: number): TimelineRow | null {
  const { planting, ctx, forecast } = one;
  const { crop, variety, today } = ctx;
  const spans = spansOf(one, year);
  // What failed, was missed or has only a year on record belongs to its season without any bar.
  if (spans.length === 0 && planting.seasonYear !== year) return null;
  const expectation = expectationOf(planting, ctx);
  const status = statusOf(planting, today, crop, variety);
  const known = { row: planting, planting, crop, ctx, expectation, status };
  return {
    kind: 'planting',
    id: planting.id,
    crop,
    title: titleOf(crop, variety?.name ?? planting.varietyName),
    words: statusWords(known, today, forecast ?? undefined),
    spans: isOnlyAYear(planting) ? [] : spans,
  };
}

/**
 * A tree that is picked. Nobody has written down when it was in the years before, so those are left
 * out. Its forecast is for the season that is open or comes next.
 */
function treeRow(tree: Tree, input: TimelineInput, year: number): TimelineRow | null {
  const { cropOf, forecasts, today } = input;
  const crop = tree.cropId ? cropOf(tree.cropId) : undefined;
  const forecast = forecasts.of.get(tree.id);
  if (!crop || !forecast || year < yearOf(today)) return null;
  const row = { kind: 'tree', id: tree.id, crop, title: tree.name } as const;
  const coming = comingHarvest(forecast);
  if (coming && isIn(coming, year)) {
    const words = forecastInShort(forecast, crop, today);
    return { ...row, words, spans: [{ look: 'harvest', ...coming }] };
  }
  if (year < yearOf(forecast.firstHarvest.from)) {
    const first = treeSeason(tree, crop, `${year}-01-01`);
    const isYoung = first !== null && yearOf(first.from) > year;
    const words = isYoung ? `Too young to pick in ${year}.` : `Its season of ${year} is over.`;
    return { ...row, words, spans: [] };
  }
  const usual = perennialSeasons(crop, undefined).map((season) => yearlyWindow(season, year));
  const [next] = usual;
  if (!next) return null;
  return {
    ...row,
    words: `Usually ready ${formatRange(next, { about: true })}.`,
    spans: usual.map((w): YearSpan => ({ look: 'harvest', isPlanned: true, ...w })),
  };
}

const startOf = ({ spans }: TimelineRow): string =>
  spans.map(({ from }) => from ?? '').sort()[0] ?? '';
const soonest = (a: TimelineRow, b: TimelineRow): number => startOf(a).localeCompare(startOf(b));

/** The year bed by bed: in each what comes first, and then its trees. */
export function timelineOf(input: TimelineInput, year: number): Timeline {
  const { forecasts, beds, trees } = input;
  const plantings = new Map<string | null, TimelineRow[]>();
  const known = new Set(beds.map(({ id }) => id));
  for (const one of forecasts.plantings) {
    const row = plantingRow(one, year);
    const { bedId } = one.planting;
    const at = bedId && known.has(bedId) ? bedId : null;
    if (row) plantings.set(at, [...(plantings.get(at) ?? []), row]);
  }
  const rowsOf = (some: readonly Tree[]) =>
    some.flatMap((tree) => treeRow(tree, input, year) ?? []);
  const inBeds = new Set(beds.flatMap((bed) => treesIn(bed, trees)));
  const all = [
    ...beds.map((bed) => ({
      bed,
      rows: [...(plantings.get(bed.id) ?? []).sort(soonest), ...rowsOf(treesIn(bed, trees))],
    })),
    {
      bed: null,
      rows: [
        ...(plantings.get(null) ?? []).sort(soonest),
        ...rowsOf(trees.filter((tree) => !inBeds.has(tree))),
      ],
    },
  ];
  const isForAny = (kept: KeptFor) => kept === 'any';
  return {
    groups: all.filter(({ rows }) => rows.length > 0),
    empty: all.flatMap(({ bed, rows }) =>
      bed && rows.length === 0 && isForAny(keptFor(bed, trees)) ? [bed] : [],
    ),
  };
}

export type CropRow = TimelineRow & { bed: Bed | null };

/** The same rows by the name of the crop, each with its bed. */
export const byCrop = ({ groups }: Timeline): CropRow[] =>
  groups
    .flatMap(({ bed, rows }) => rows.map((row) => ({ ...row, bed })))
    .sort((a, b) => a.title.localeCompare(b.title) || soonest(a, b));

/** The years to choose from: from the first on record to the one that is planned next. */
export function yearsOf({ forecasts, today }: TimelineInput, next: number): number[] {
  const first = Math.min(yearOf(today), ...forecasts.plantings.map((p) => p.planting.seasonYear));
  return Array.from({ length: Math.max(next, yearOf(today) + 1) - first + 1 }, (_, i) => first + i);
}
