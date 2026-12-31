/** What grew in a bed, year by year, and which soil diseases it holds. */
import { turnedInOn } from '../condition/ledger';
import { addDays, daysBetween, yearOf } from '../dates';
import { area, localBedShape, overlapFraction } from '../geometry';
import { expectationOf, frostUnderCover, withHarvests } from '../schedule';
import type {
  Amendment,
  Bed,
  Crop,
  Family,
  FrostDates,
  Harvest,
  ISODate,
  Planting,
  Problem,
  ProblemLog,
  RotationGroup,
  Shape,
} from '../types';
import { groundSpan, growingSeason, seasonAfter, wentInOn } from './ground';
import { type CropLookup, countsAs, greenManureCountsAs } from './groups';

/** Everything the rotation rules read. Rows may cover every bed; each function picks its own. */
export interface RotationContext {
  plantings: readonly Planting[];
  crops: CropLookup;
  /** The day to go by. A plan that nobody carried out in time by then has not grown anywhere. */
  today: ISODate;
  /** The plot's own frost dates. With the cover of the bed they say how long there is time. */
  frost: FrostDates;
  beds: readonly (Pick<Bed, 'id' | 'cover'> & Partial<Pick<Bed, 'shape' | 'earlier'>>)[];
  /** What was picked went in, also when nobody ticked that it did. */
  harvests: readonly Pick<Harvest, 'plantingId' | 'date'>[];
  amendments?: readonly Amendment[];
  problemLogs?: readonly ProblemLog[];
  problems?: (problemId: string) => Problem | undefined;
}

export interface HistoryCrop {
  group: RotationGroup;
  family: Family;
  /** Absent for a green manure that was only written in the ledger. */
  cropId?: string;
  plantingId?: string;
  /** The planting that it grew among, such as basil among tomatoes. */
  hostId?: string;
  /** When it was, or is planned to be, in the ground. Null = not known. */
  from: ISODate | null;
  to: ISODate | null;
  /** It died, so it needs no more room. */
  failed?: true;
  /** It makes way for a crop, so it always comes before that season's crop. */
  greenManure?: true;
  /** Bed-local, as on the planting. Absent = the whole bed. */
  region?: Shape;
  /** How much of the bed that is, from 0 to 1. Absent = the whole bed, or not known. */
  share?: number;
  /**
   * How much of that ground it had to itself over a season, from 0 to 1: less for a crop among
   * others, and for one that was soon out again. Absent = all of it.
   */
  filled?: number;
}

export interface BedYear {
  /** A growing season, not a harvest year: see `growingSeason`. */
  year: number;
  crops: HistoryCrop[];
  /** Each group once, in the order they were grown. */
  groups: RotationGroup[];
}

/** Newest year first. Years with nothing in them are left out. */
export type BedHistory = BedYear[];

/**
 * From here on a family was a main crop of the bed. No source gives a size, so this is our own
 * judgement (03 §5.6).
 */
const MAIN_SHARE = 0.4;
/** A crop that stood this long used the bed for a season. */
const FULL_SEASON_DAYS = 90;

/** How much of a bed some crops of one season had between them, from 0 to 1. */
export const shareOf = (crops: readonly HistoryCrop[]): number =>
  Math.min(
    1,
    crops.reduce((sum, { share = 1, filled = 1 }) => sum + share * filled, 0),
  );

/** The same for a piece of the bed, so a crop that never touched it counts for nothing. */
export const shareOn = (ground: Shape, crops: readonly HistoryCrop[]): number =>
  Math.min(
    1,
    crops.reduce(
      (sum, { region, filled = 1 }) =>
        sum + (region ? overlapFraction(ground, region) : 1) * filled,
      0,
    ),
  );

export const isMain = (share: number): boolean => share >= MAIN_SHARE;

/** The seasons in which a group was a main crop of the bed. The newest first. */
export const yearsOf = (history: BedHistory, group: RotationGroup): number[] =>
  history.flatMap(({ year, crops }) =>
    isMain(shareOf(crops.filter((c) => c.group === group))) ? year : [],
  );

/** A crop with the first and the last season that it counts in. */
interface Entry {
  crop: HistoryCrop;
  first: number;
  last: number;
}

/** How much of a season a crop used, from 0 to 1. */
export const seasonShare = (from: ISODate, to: ISODate): number =>
  Math.max(0, Math.min(1, daysBetween(from, to) / FULL_SEASON_DAYS));

/** A crop that is still there, with nothing to say when it goes, is taken to stay this long. */
const OPEN_END_DAYS = 180;

function endOf({ crop: { from, to }, last }: Entry): ISODate | null {
  if (to || !from) return to;
  // What stays for years has all of its seasons.
  const [, later = from] = [`${last}-12-31`, addDays(from, OPEN_END_DAYS)].sort();
  return later;
}

/** For how much of its own time in the ground a crop had another one there. All of it if unknown. */
function timeTogether(own: Entry, other: Entry): number {
  const [ownEnd, otherEnd] = [endOf(own), endOf(other)];
  const { from } = own.crop;
  if (!from || !ownEnd || !other.crop.from || !otherEnd) return 1;
  const [, start = from] = [from, other.crop.from].sort();
  const [end = ownEnd] = [ownEnd, otherEnd].sort();
  return Math.max(0, daysBetween(start, end)) / Math.max(1, daysBetween(from, ownEnd));
}

/** How much of its ground and of a season a crop had to itself, given what else grew in the bed. */
function filledBy(entry: Entry, all: readonly Entry[]): number {
  const { crop, first, last } = entry;
  const company = all.reduce((sum, other) => {
    if (other.crop === crop || other.first > last || other.last < first) return sum;
    // What grows among a crop makes do with the room that is left, and that one stays the main crop.
    if (other.crop.hostId && other.crop.hostId === crop.plantingId) return sum;
    const time = timeTogether(entry, other);
    if (time === 0) return sum;
    const { region, share = 1 } = other.crop;
    const ground = region && crop.region ? overlapFraction(crop.region, region) : share;
    return sum + time * ground;
  }, 0);
  const end = endOf(entry);
  return (crop.from && end ? seasonShare(crop.from, end) : 1) / (1 + company);
}

/** A plan that nobody carried out, and that comes too late by now. It grew nowhere, nor will it. */
export function hasLapsed(planting: Planting, crop: Crop, ctx: RotationContext): boolean {
  const { beds, harvests, frost, today } = ctx;
  const cover = beds.find((bed) => bed.id === planting.bedId)?.cover ?? 'open';
  return expectationOf(withHarvests(planting, harvests), {
    crop,
    variety: crop.varieties.find((v) => v.id === planting.varietyId),
    frost: frostUnderCover(frost, cover),
    today,
  }).lapsed;
}

/** This long after coming up, seedlings have grown into plants with roots. */
const SEEDLING_DAYS = 42;
/** For a crop that does not say how long its seed takes. */
const USUAL_GERMINATION_DAYS = 14;

/**
 * A crop that failed as seed, or in a seedbed elsewhere, never hosted anything here. One that failed
 * as a plant did, and so did one that was already growing when it was added, which has no start in
 * its plan or its log.
 */
function wasInGround(planting: Planting, crop: Crop): boolean {
  const { failed, methodId, plan, actual } = planting;
  if (!failed || actual.plantOut || actual.firstHarvest) return true;
  const sown = wentInOn(planting);
  const method = crop.methods.find((m) => m.id === methodId);
  const isUp = method?.germinationDays?.[1] ?? USUAL_GERMINATION_DAYS;
  if (sown && actual.clear && daysBetween(sown, actual.clear) >= isUp + SEEDLING_DAYS) return true;
  const starts = [plan, actual].flatMap((s) => [s.sowIndoors, s.sowDirect, s.plantOut]);
  return !starts.some(Boolean);
}

/**
 * The bed's past and planned crops by growing season, without the plans that nobody carried out in
 * time. A perennial counts in every season from its first until it is cleared, or until `through`. A
 * green manure counts from the year it was sown, so that one sown in September comes before the next
 * year's crop however late it is cut down.
 */
export function bedHistory(bedId: string, ctx: RotationContext, through: number): BedHistory {
  const { shape, earlier } = ctx.beds.find((bed) => bed.id === bedId) ?? {};
  const ground = shape && localBedShape(shape);
  const bedCm2 = shape && area(shape);
  const entries: Entry[] = [];
  const add = (crop: HistoryCrop, first: number, last = first) => {
    entries.push({ crop, first, last });
  };

  // Cut down by the end of June, it made way for that year's crop and belongs to the year before.
  const addGreen = (crop: HistoryCrop, seasonYear: number) => {
    const first = crop.from ? yearOf(crop.from) : seasonYear;
    const last = crop.to ? yearOf(addDays(crop.to, -181)) : first;
    add({ ...crop, greenManure: true }, first, Math.max(first, last));
  };

  for (const planting of ctx.plantings) {
    const crop = ctx.crops(planting.cropId);
    if (planting.bedId !== bedId || planting.deletedAt !== null || !crop) continue;
    if (!wasInGround(planting, crop) || hasLapsed(planting, crop, ctx)) continue;
    const { seasonYear, failed } = planting;
    const { from, to } = groundSpan(planting, crop);
    const entry: HistoryCrop = {
      group: countsAs(crop),
      family: crop.family,
      cropId: crop.id,
      plantingId: planting.id,
      ...(planting.hostId ? { hostId: planting.hostId } : {}),
      from,
      // The plan no longer says when a dead crop goes.
      to: failed ? (planting.actual.clear ?? null) : to,
      ...(failed ? { failed } : {}),
      ...(planting.region ? { region: planting.region } : {}),
      ...(planting.region && ground && bedCm2
        ? {
            // Some of what grew there before the bed was changed may be off it now.
            share: earlier
              ? overlapFraction(ground, planting.region)
              : area(planting.region) / bedCm2,
          }
        : {}),
    };
    if (crop.rotationGroup === 'green-manure') {
      addGreen(entry, seasonYear);
    } else if (crop.lifecycle === 'perennial') {
      const first = from ? Math.min(seasonAfter(from), seasonYear) : seasonYear;
      // Cleared by the end of March, it was not there for that year's season.
      const gone = entry.to ? yearOf(addDays(entry.to, -90)) : failed ? first : through;
      add(entry, first, Math.max(first, gone));
    } else {
      add(entry, growingSeason({ from, to }, seasonYear));
    }
  }

  const lines = (ctx.amendments ?? []).filter((a) => a.bedId === bedId && a.deletedAt === null);
  for (const line of lines) {
    if (line.kind !== 'green-manure-sown') continue;
    const to = turnedInOn(line, lines)?.date ?? null;
    addGreen({ ...greenManureCountsAs(line.material), from: line.date, to }, yearOf(line.date));
  }

  const years = new Map<number, HistoryCrop[]>();
  for (const entry of entries) {
    // One object for all its seasons, so that a crop can be told from another one like it.
    const filled = filledBy(entry, entries);
    const crop = filled < 1 ? { ...entry.crop, filled } : entry.crop;
    for (let y = entry.first; y <= Math.min(entry.last, through); y++) {
      years.set(y, [...(years.get(y) ?? []), crop]);
    }
  }
  return [...years]
    .sort(([a], [b]) => b - a)
    .map(([year, crops]) => {
      const inOrder = crops.toSorted((a, b) => (a.from ?? '').localeCompare(b.from ?? ''));
      return { year, crops: inOrder, groups: [...new Set(inOrder.map((c) => c.group))] };
    });
}

/**
 * How long to keep hosts out, where that is shorter than the disease survives. RHS: clubroot spores
 * last up to 20 years and white rot at least 15, potato cyst nematode needs 5 to 6 years or more,
 * and blight 4 or more (docs/research/02 §3). After `avoidYears` a host is allowed with a caution.
 */
const avoidYears: Record<string, number> = {
  clubroot: 7,
  'potato-cyst-nematode': 6,
  'late-blight': 3,
};

export interface SoilDisease {
  problemId: string;
  /** The latest year it was logged in this bed. */
  seenYear: number;
  /** Hosts are ruled out in years before this. */
  avoidUntilYear: number;
  /** It may still be in the soil in years before this. */
  persistsUntilYear: number;
  /** Rotation groups or crop ids. */
  affects: string[];
  /**
   * The groups with hosts in them. 'all' for one that is named itself, and 'some' when only crops of
   * it are. Potatoes and tomatoes together stand for their whole group.
   */
  groups: Partial<Record<RotationGroup, 'all' | 'some'>>;
}

/**
 * Diseases logged in a bed, or on a crop in it, that stay in the soil. Marking the log as resolved
 * changes nothing here: the crop may be gone, the spores are not.
 */
export function soilDiseases(
  bedId: string,
  ctx: Pick<RotationContext, 'plantings' | 'crops' | 'problemLogs' | 'problems'>,
): SoilDisease[] {
  const inBed = new Set(ctx.plantings.filter((p) => p.bedId === bedId).map((p) => p.id));
  const found = new Map<string, SoilDisease>();
  for (const log of ctx.problemLogs ?? []) {
    const here = log.bedId ? log.bedId === bedId : inBed.has(log.plantingId ?? '');
    if (!here || log.deletedAt !== null || !log.problemId) continue;
    const problem = ctx.problems?.(log.problemId);
    if (!problem?.soilPersistenceYears) continue;
    const seenYear = Math.max(yearOf(log.date), found.get(problem.id)?.seenYear ?? 0);
    const persists = problem.soilPersistenceYears;
    found.set(problem.id, {
      problemId: problem.id,
      seenYear,
      avoidUntilYear: seenYear + Math.min(avoidYears[problem.id] ?? persists, persists),
      persistsUntilYear: seenYear + persists,
      affects: problem.affects,
      groups: hostGroups(problem.affects, ctx.crops),
    });
  }
  return [...found.values()];
}

function hostGroups(affects: readonly string[], crops: CropLookup): SoilDisease['groups'] {
  const groups: SoilDisease['groups'] = {};
  for (const id of affects) {
    const crop = crops(id);
    const group = crop ? countsAs(crop) : (id as RotationGroup);
    if (!crop) groups[group] = 'all';
    else groups[group] ??= 'some';
  }
  const catches = (kind: string) => affects.some((id) => id.includes(kind));
  if (groups.solanaceae && catches('potato') && catches('tomato')) groups.solanaceae = 'all';
  return groups;
}
