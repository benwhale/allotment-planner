/** Everything that grows on the plot in a year, as rows with bars. */
import { yearOf } from '@/domain/dates';
import {
  type Foreseen,
  forecastInShort,
  isBegun,
  type PlotForecasts,
  seasonWords,
  statusWords,
} from '@/domain/forecast';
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
import type { Bed, Crop, HarvestForecast, ISODate, Tree } from '@/domain/types';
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

/** Whether a stretch of time, which ends on the day it is given up to, shows in a year. */
const isIn = ({ from, to }: Pick<YearSpan, 'from' | 'to'>, year: number): boolean =>
  (from ?? '') <= `${year}-12-31` && (to === null || to > `${year}-01-01`);

/**
 * The bars of a planting. The harvest that is planned stands beside the one that is expected as soon
 * as it has been started, so that any drift shows. Until then there is only the plan.
 */
export function spansOf({ planting, ctx, forecast }: Foreseen, year: number): YearSpan[] {
  const { raised, inBed, picked } = phasesOf(planting, ctx, yearWindow(year));
  const isPlanned = statusOf(planting, ctx.today, ctx.crop, ctx.variety) === 'planned';
  const coming = isPlanned ? null : comingHarvest(planting.actual.firstHarvest, forecast);
  const harvests = coming
    ? [...picked.filter(({ from, to }) => to < coming.from || from > coming.to), coming]
    : picked;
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
  const { firstHarvest: first, lastHarvest, clear } = planting.plan;
  const end = lastHarvest?.to ?? clear?.to;
  if (!isPlanned && first && end && !isPerennial(ctx.crop)) {
    spans.push({ look: 'harvest', isPlanned: true, from: first.from, to: end });
  }
  spans.push(...harvests.map((w): YearSpan => ({ look: 'harvest', isPlanned, ...w })));
  return spans.filter((span) => isIn(span, year));
}

/** From the first day that it may be ready, or that it was picked, to the last that is expected. */
function comingHarvest(picked: ISODate | undefined, forecast: HarvestForecast | null) {
  if (!forecast) return null;
  const { firstHarvest, lastHarvest } = forecast;
  const from = picked && isBegun(forecast) ? picked : firstHarvest.from;
  return from < lastHarvest.to ? { from, to: lastHarvest.to } : null;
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

/** Nobody has written down when a tree was picked in the years before, so those are left out. */
function treeRow(tree: Tree, input: TimelineInput, year: number): TimelineRow | null {
  const { cropOf, forecasts, today } = input;
  const crop = tree.cropId ? cropOf(tree.cropId) : undefined;
  if (!crop || year < yearOf(today)) return null;
  const forecast = forecasts.of.get(tree.id);
  const next = treeSeason(tree, crop, today);
  const usual = perennialSeasons(crop, undefined)
    .map((season) => yearlyWindow(season, year))
    .filter(({ from }) => next && from >= next.from.slice(0, 4));
  const row = { kind: 'tree', id: tree.id, crop, title: tree.name } as const;
  const coming = forecast && { from: forecast.firstHarvest.from, to: forecast.lastHarvest.to };
  if (coming && isIn(coming, year)) {
    const spans: YearSpan[] = [{ look: 'harvest', ...coming }];
    return { ...row, words: forecastInShort(forecast, crop, today), spans };
  }
  const spans = usual.map((w): YearSpan => ({ look: 'harvest', isPlanned: true, ...w }));
  const [first] = usual;
  if (!first || !next) return { ...row, words: 'Too young to pick from that year.', spans };
  const isNext = yearOf(next.from) === year;
  const words = isNext
    ? seasonWords(next, crop, today)
    : `Usually ready ${formatRange(first, { about: true })}.`;
  return { ...row, words, spans };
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
