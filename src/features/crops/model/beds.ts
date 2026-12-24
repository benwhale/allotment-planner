/** Which beds a crop could go in, the best of them first. */
import { problemById } from '@/data/problems';
import { describeReasons, formatAbout } from '@/domain/reasons';
import { bedHistory, type RotationLevel, rotationCheck, soilDiseases } from '@/domain/rotation';
import {
  type CropChoice,
  cropNoun,
  frostUnderCover,
  groundPeriod,
  isPerennial,
  nextPlan,
  nextStart,
  seasonYearOf,
  withHarvests,
} from '@/domain/schedule';
import { freeDuring, type Occupant } from '@/domain/spacing';
import type {
  Amendment,
  Bed,
  Crop,
  FrostDates,
  Harvest,
  ISODate,
  Planting,
  ProblemLog,
  Variety,
} from '@/domain/types';

/** What is on record about the plot. */
export interface Records {
  beds: readonly Bed[];
  plantings: readonly Planting[];
  harvests: readonly Harvest[];
  amendments: readonly Amendment[];
  problemLogs: readonly ProblemLog[];
  crop: (id: string) => Crop | undefined;
  variety: (cropId: string, varietyId: string | undefined) => Variety | undefined;
}

export interface BedChoice {
  bed: Bed;
  room: 'free' | 'part' | 'full';
  /** 'Free, after the garlic.' or 'Full until about mid Jul, with garlic.' */
  roomWords: string;
  rotation: RotationLevel;
  /** Why it is too soon, or nothing. */
  rotationWords: string;
}

/** The same records as the rotation rules read them. */
export const rotationContext = (records: Omit<Records, 'beds' | 'harvests' | 'variety'>) => ({
  plantings: records.plantings,
  amendments: records.amendments,
  problemLogs: records.problemLogs,
  crops: records.crop,
  problems: problemById,
});

/** A bed with less of it free than this is taken. One with more than the second is all free. */
const LEAST_FREE = 0.1;
const MOST_FREE = 0.95;

interface Neighbour extends Occupant {
  noun: string;
}

/** Every bed, those with room and a rested soil first. */
export function bedsFor(
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
  records: Records,
  frost: FrostDates,
  today: ISODate,
): BedChoice[] {
  const order = { ok: 0, caution: 2, avoid: 4 } as const;
  const rank = ({ rotation, room }: BedChoice) =>
    order[rotation] + { free: 0, part: 1, full: 3 }[room];
  return records.beds
    .map((bed) => bedFor(bed, { crop, variety }, records, frost, today))
    .sort((a, b) => rank(a) - rank(b) || byName(a.bed.name, b.bed.name));
}

const byName = new Intl.Collator('en-GB', { numeric: true }).compare;

function bedFor(
  bed: Bed,
  { crop, variety }: Pick<CropChoice, 'crop' | 'variety'>,
  records: Records,
  openFrost: FrostDates,
  today: ISODate,
): BedChoice {
  const frost = frostUnderCover(openFrost, bed.cover);
  const { method } = nextStart({ crop, variety }, frost, today);
  const plan = nextPlan({ crop, variety, method }, frost, today);
  const from = (plan.plantOut ?? plan.sowDirect)?.from ?? today;
  const to = isPerennial(crop) ? null : ((plan.clear ?? plan.lastHarvest)?.to ?? null);

  const neighbours = neighboursIn(bed, records, frost, today);
  const { freeFraction } = freeDuring(bed, neighbours, from, to);
  const room = freeFraction > MOST_FREE ? 'free' : freeFraction > LEAST_FREE ? 'part' : 'full';

  const year = seasonYearOf(plan) ?? Number(from.slice(0, 4));
  const context = rotationContext(records);
  const check = rotationCheck(
    { crop, year, from, to, ...(variety && { variety }) },
    bedHistory(bed.id, context, year),
    soilDiseases(bed.id, context),
  );
  return {
    bed,
    room,
    roomWords: roomWords(room, neighbours, from),
    rotation: check.level,
    rotationWords:
      check.level === 'ok' ? '' : describeReasons(check.reasons, { year: check.season }),
  };
}

function neighboursIn(
  bed: Bed,
  { plantings, harvests, crop: cropOf, variety: varietyOf }: Records,
  frost: FrostDates,
  today: ISODate,
): Neighbour[] {
  return plantings.flatMap((row) => {
    const crop = cropOf(row.cropId);
    if (row.bedId !== bed.id || !crop) return [];
    const ctx = { crop, variety: varietyOf(row.cropId, row.varietyId), frost, today };
    const ground = groundPeriod(withHarvests(row, harvests), ctx);
    if (!ground || (ground.until !== null && ground.until <= today)) return [];
    return [{ id: row.id, region: row.region, noun: cropNoun(crop), ...ground }];
  });
}

function roomWords(
  room: BedChoice['room'],
  neighbours: readonly Neighbour[],
  from: ISODate,
): string {
  const nouns = (some: readonly Neighbour[]) => [...new Set(some.map((n) => n.noun))].join(', ');
  const before = neighbours.filter((n) => n.until !== null && n.until <= from);
  const there = neighbours.filter((n) => !before.includes(n));
  if (room === 'free') {
    if (before.length > 0) return `Free by then, after the ${nouns(before)}.`;
    return there.length > 0 ? `Free, with room left by the ${nouns(there)}.` : 'Nothing in it.';
  }
  if (room === 'part') return `Part of it is free, beside the ${nouns(there)}.`;
  const ends = there.map((n) => n.until);
  const last = ends.includes(null) ? undefined : ends.sort().at(-1);
  return `Full of ${nouns(there)}${last ? ` until about ${formatAbout(last)}` : ''}.`;
}
