/** The rotation of the whole plot: beds by seasons, and which bed suits which family next. */
import { type KeptFor, keptFor } from '@/domain/grow-list/beds';
import {
  countsAs,
  type HistoryCrop,
  hostsOf,
  isMain,
  type RotationCheck,
  recordStart,
  rotationGroups,
  rotationRules,
  type SoilDisease,
  seasonAfter,
  shareOf,
} from '@/domain/rotation';
import type { Bed, Crop, ISODate, Planting, RotationGroup, Tree } from '@/domain/types';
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
  /** Some of it is planned where a disease that it catches is in the soil. */
  isInfected: boolean;
}

export interface BedLine {
  bed: Bed;
  seasons: { year: number; marks: Mark[] }[];
}

export type Repeat = RotationCheck & { bed: Bed; planting: Planting };

/** A disease in the soil of a bed. */
export interface Infected {
  bed: Bed;
  disease: SoilDisease;
  /** It catches only these, and not the whole family. */
  crops?: Crop[];
  /** They are to be kept out of there. Later on, another bed is only safer. */
  isStrict: boolean;
}

/** Where a family could go in the season to plan for. */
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
  infected: Infected[];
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
  /** Diseases that catch crops which no family has a line for, such as sweetcorn. */
  others: Infected[];
  /** Beds of the table that nothing new can go in, because they rest or are full of what stays. */
  closed: { bed: Bed; rests: boolean }[];
  /** Beds of the table with nothing on record, although others have something. */
  blank: Bed[];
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
  const open = taking.filter(({ bed, rotation }) => isOpen(bed, rotation, season));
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
      .sort((a, b) => Number(isForDisease(b)) - Number(isForDisease(a))),
    families: familiesOf(open, season, open.length === taking.length),
    others: open.flatMap((one) =>
      infectedIn(one, season).flatMap(({ groups, crops, ...found }) => {
        const rest = crops.filter((crop) => !rotationRules[countsAs(crop)]);
        return rest.length > 0 ? { ...found, crops: rest } : [];
      }),
    ),
    closed: taking.flatMap((one) =>
      open.includes(one) ? [] : { bed: one.bed, rests: one.bed.use !== 'annual' },
    ),
    blank:
      starts.length > 0
        ? open.flatMap(({ bed, rotation }) =>
            recordStart(rotation.rows, season - 1) === undefined ? bed : [],
          )
        : [],
    since: starts.length > 0 ? Math.min(...starts) : undefined,
  };
}

function marksOf({ rows, tooSoon }: BedRotation, year: number): Mark[] {
  const against = new Map(
    tooSoon.map((one) => [one.planting.id, isForDisease(one) ? 'disease' : 'repeat']),
  );
  const groups = rows.find((row) => row.year === year)?.groups ?? [];
  return groups.map(({ group, crops }) => {
    const own = crops.map(({ plantingId }) => against.get(plantingId ?? ''));
    return {
      group,
      crops,
      isMain: isMain(shareOf(crops)),
      isTooSoon: own.includes('repeat'),
      isInfected: own.includes('disease'),
    };
  });
}

/** Whether a plan is spoken against for a disease in the soil, and not only for a repeat. */
export const isForDisease = ({ reasons }: Pick<RotationCheck, 'reasons'>): boolean =>
  reasons.some(({ kind }) => kind === 'soil-disease');

/** From this share of a bed on, there is no room worth a rotation. */
const FULL = 0.8;

/** Whether something new can go in for a season: not where it rests, or is full of what stays. */
function isOpen(bed: Bed, { rows }: BedRotation, season: number): boolean {
  if (bed.use !== 'annual') return false;
  const staying = rows
    .filter(({ year }) => year === season || year === season - 1)
    .map(({ groups }) =>
      groups
        .flatMap(({ crops }) => crops)
        .filter(({ group, to }) => group === 'perennial' && (!to || to > `${season}-06-30`)),
    );
  return !staying.some((crops) => shareOf(crops) >= FULL);
}

function infectedIn({ bed, rotation }: { bed: Bed; rotation: BedRotation }, season: number) {
  return rotation.diseases.map((disease) => ({
    bed,
    disease,
    isStrict: season < disease.avoidUntilYear,
    ...hostsOf(disease, rotation.ctx.crops),
  }));
}

/** The families that the rotation moves about, by the same rules as on the sheet of a bed. */
function familiesOf(
  open: readonly { bed: Bed; rotation: BedRotation }[],
  season: number,
  isAll: boolean,
): FamilyLine[] {
  const groups = (Object.keys(rotationGroups) as RotationGroup[]).filter((g) => rotationRules[g]);
  return groups.map((group) => {
    const line: FamilyLine = {
      group,
      here: [],
      good: [],
      isRest: isAll,
      patch: [],
      wait: [],
      infected: [],
    };
    const gap = rotationRules[group]?.minGapYears ?? 0;
    for (const one of open) {
      const { bed, rotation } = one;
      const had = rotation.rows.flatMap(({ year, groups }) => {
        const crops = groups.find((g) => g.group === group)?.crops;
        return crops && year <= season && year > season - gap
          ? { year, isMain: isMain(shareOf(crops)) }
          : [];
      });
      const found = infectedIn(one, season).flatMap(
        ({ groups, crops, ...infected }): Infected[] => {
          const own = crops.filter((crop) => countsAs(crop) === group);
          if (groups.includes(group)) return [infected];
          return own.length > 0 ? [{ ...infected, crops: own }] : [];
        },
      );
      line.infected.push(...found);
      // What is planned counts too, as it does when a crop is checked.
      const main = had.find(({ year, isMain }) => isMain && year < season);
      const whole = found.filter(({ crops }) => !crops);
      if (had.some(({ year }) => year === season)) line.here.push(bed);
      else if (
        main &&
        !whole.some((d) => d.isStrict && d.disease.avoidUntilYear >= main.year + gap)
      )
        line.wait.push({ bed, backIn: main.year + gap });
      else if (whole.length > 0) continue;
      else if (had.length > 0) line.patch.push(bed);
      else line.good.push(bed);
    }
    line.wait.sort((a, b) => a.backIn - b.backIn);
    return line;
  });
}
