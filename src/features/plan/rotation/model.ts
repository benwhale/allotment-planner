/** The rotation of the whole plot: beds by seasons, and which bed suits which family next. */
import { type KeptFor, keptFor } from '@/domain/grow-list/beds';
import {
  type HistoryCrop,
  isMain,
  type RotationCheck,
  recordStart,
  rotatingBeds,
  rotationGroups,
  rotationRules,
  type SoilDisease,
  seasonAfter,
  shareOf,
} from '@/domain/rotation';
import type { Bed, ISODate, Planting, RotationGroup, Tree } from '@/domain/types';
import type { BedRotation } from '@/services/rotation';

const SEASONS_SHOWN = 5;

export interface RotationInput {
  beds: readonly Bed[];
  trees: readonly Pick<Tree, 'x' | 'y'>[];
  rotations: ReadonlyMap<string, BedRotation>;
  today: ISODate;
}

/** A family in a bed in a season. */
export interface Mark {
  group: RotationGroup;
  crops: HistoryCrop[];
  /** It had a good part of the bed. The advice hardly minds a smaller patch. */
  isMain: boolean;
  /** Some of it is planned sooner than the family does well there again. */
  isTooSoon: boolean;
}

export interface BedLine {
  bed: Bed;
  seasons: { year: number; marks: Mark[] }[];
}

export type Repeat = RotationCheck & { bed: Bed; planting: Planting };

/** Where a family could go in the season to plan for. Each bed is in one of the lists. */
export interface FamilyLine {
  group: RotationGroup;
  /** It is in the ground there for that season, or planned. */
  here: Bed[];
  /** None on record, or long enough ago. */
  good: Bed[];
  /** Those are all the beds of the table that are in none of the other lists. */
  isRest: boolean;
  /** They had a small patch of it lately, which hardly matters. */
  patch: Bed[];
  /** Better left for now, the first to be ready again at the top. */
  wait: { bed: Bed; backIn: number }[];
  /** A disease that it catches was found there, so this is more than a wish. */
  keepOut: { bed: Bed; disease: SoilDisease }[];
}

export interface PlotRotation {
  /** The season to plan for. */
  season: number;
  /** The oldest first. */
  years: number[];
  lines: BedLine[];
  /** Beds that take no part, with what they are for. */
  apart: { bed: Bed; kept: KeptFor }[];
  repeats: Repeat[];
  families: FamilyLine[];
  /** The first season with anything on record. */
  since: number | undefined;
}

export function plotRotation({ beds, trees, rotations, today }: RotationInput): PlotRotation {
  const season = seasonAfter(today);
  const kept = beds.map((bed) => ({ bed, kept: keptFor(bed, trees) }));
  // One that rests for a year still takes part.
  const takesPart = (one: { kept: KeptFor }) => one.kept === 'any' || one.kept === 'rest';
  const taking = kept.filter(takesPart).flatMap(({ bed }) => {
    const rotation = rotations.get(bed.id);
    return rotation ? [{ bed, rotation }] : [];
  });

  const known = taking.flatMap(({ rotation }) => rotation.rows.map(({ year }) => year));
  const last = Math.max(season, ...known);
  const first = Math.max(last - SEASONS_SHOWN + 1, Math.min(season, ...known));
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  const starts = taking.flatMap(({ rotation }) => recordStart(rotation.rows, season) ?? []);
  return {
    season,
    years,
    lines: taking.map(({ bed, rotation }) => ({
      bed,
      seasons: years.map((year) => ({ year, marks: marksOf(rotation, year) })),
    })),
    apart: kept.filter((one) => !takesPart(one)),
    repeats: taking
      .flatMap(({ bed, rotation }) => rotation.tooSoon.map((one) => ({ ...one, bed })))
      .sort((a, b) => Number(b.level === 'avoid') - Number(a.level === 'avoid')),
    families: familiesOf(taking, season),
    since: starts.length > 0 ? Math.min(...starts) : undefined,
  };
}

function marksOf({ rows, tooSoon }: BedRotation, year: number): Mark[] {
  const soon = new Set(tooSoon.map(({ planting }) => planting.id));
  const groups = rows.find((row) => row.year === year)?.groups ?? [];
  return groups.map(({ group, crops }) => ({
    group,
    crops,
    isMain: isMain(shareOf(crops)),
    isTooSoon: crops.some(({ plantingId }) => plantingId !== undefined && soon.has(plantingId)),
  }));
}

/** The families that the rotation moves about, by the same advice as on the sheet of a bed. */
function familiesOf(
  taking: readonly { bed: Bed; rotation: BedRotation }[],
  season: number,
): FamilyLine[] {
  const open = taking.filter(
    ({ bed, rotation }) =>
      bed.use === 'annual' && rotatingBeds([bed], rotation.ctx, season).length > 0,
  );
  const groups = (Object.keys(rotationGroups) as RotationGroup[]).filter((g) => rotationRules[g]);
  return groups.map((group) => {
    const line: FamilyLine = {
      group,
      here: [],
      good: [],
      isRest: open.length === taking.length,
      patch: [],
      wait: [],
      keepOut: [],
    };
    const gap = rotationRules[group]?.minGapYears ?? 0;
    for (const { bed, rotation } of open) {
      const { rows, waiting, diseases } = rotation;
      const had = (from: number, to: number) =>
        rows.some((r) => r.year >= from && r.year <= to && r.groups.some((g) => g.group === group));
      const disease = diseases.find((d) => d.groups[group] === 'all' && season < d.avoidUntilYear);
      const later = waiting.find((one) => one.group === group);
      if (had(season, season)) line.here.push(bed);
      else if (disease) line.keepOut.push({ bed, disease });
      else if (later) line.wait.push({ bed, backIn: later.backIn });
      else if (had(season - gap + 1, season - 1)) line.patch.push(bed);
      else line.good.push(bed);
    }
    line.wait.sort((a, b) => a.backIn - b.backIn);
    return line;
  });
}
