/** The beds as the draft sees them: what stands there, what grew there, and how the place is. */
import { problemById } from '../../data/problems';
import { fullLedger, type LedgerLine } from '../condition';
import {
  area,
  areaM2,
  centroid,
  distanceToShape,
  intersectionArea,
  overlaps,
  translate,
} from '../geometry';
import { keptFor, type PlotRecords, siteOf } from '../grow-list/beds';
import { bedsDrawnOnBy, rootZones, towards } from '../influences';
import {
  type BedHistory,
  bedHistory,
  countsAs,
  type RotationContext,
  type SoilDisease,
  soilDiseases,
} from '../rotation';
import { frostUnderCover, groundPeriod, withHarvests } from '../schedule';
import type {
  Bed,
  Crop,
  FrostDates,
  ISODate,
  Planting,
  Rect,
  RotationGroup,
  Shape,
  Variety,
} from '../types';
import { groundOf, maskOf } from './parts';
import { FOR_GOOD, type Stay } from './timing';

/** Something that is in the bed, or is planned there, whatever the draft says. */
export interface Standing extends Stay {
  plantingId: string;
  row: Planting;
  crop: Crop;
  variety: Variety | undefined;
  group: RotationGroup;
  /** Bed-local. Absent for all of the bed. */
  region?: Shape;
  mask: number;
  /** It is in a draft, and nobody has used that yet. */
  isDrafted?: true;
}

export interface Drinker {
  kind: 'tree' | 'hedge';
  id: string;
  pct: number;
}

export interface Site {
  bed: Bed;
  ground: Rect;
  areaM2: number;
  standing: readonly Standing[];
  history: BedHistory;
  /** The first season that is on record. Null when nobody has noted what grew here. */
  since: number | null;
  diseases: readonly SoilDisease[];
  ledger: readonly LedgerLine[];
  /** The share of its water that trees and hedges take together, in summer. */
  thirstPct: number;
  /** Each of them, with its part of that. The thirstiest first. */
  drinkers: readonly Drinker[];
  /** Hours of direct sun on a clear day in June. */
  sunHours: number;
  /** The nearest butt or tap, and how far it is: 0 for the nearest bed, 1 for the furthest. */
  water: { structureId: string; far: number } | null;
  /** How much of the beds behind it a tall crop here would keep the sun off, from 0 to 1. */
  shades: number;
}

export interface Around {
  records: PlotRecords;
  season: number;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
}

export const rotationContextOf = ({ records, frost, today }: Around): RotationContext => ({
  ...records,
  crops: records.crop,
  problems: problemById,
  frost,
  today,
});

export function sitesFor(around: Around): Site[] {
  const { records, season } = around;
  const context = rotationContextOf(around);
  const ledger = fullLedger({ ...records, crops: records.crop });
  // One for crops that stay, for trees or for seedlings, or one that rests, is never free ground.
  const beds = records.beds.filter((bed) => keptFor(bed, records.trees) === 'any');
  const waters = watersNear(beds, records);
  // Trees stand above any crop.
  const inShade = records.beds.filter((bed) => keptFor(bed, records.trees) !== 'trees');
  return beds.flatMap((bed) => {
    const ground = groundOf(bed);
    if (!ground) return [];
    const history = bedHistory(bed.id, context, season);
    const past = history.filter(({ year }) => year < season);
    const { thirstPct, sunHours } = siteOf(bed, records);
    return {
      bed,
      ground,
      areaM2: areaM2(bed.shape),
      standing: standingIn(bed, ground, around),
      history,
      since: past.at(-1)?.year ?? null,
      diseases: soilDiseases(bed.id, context),
      ledger: ledger.filter((line) => line.bedId === bed.id),
      thirstPct,
      drinkers: drinkersOf(bed, records, thirstPct),
      sunHours,
      water: waters.get(bed.id) ?? null,
      shades: shadeBehind(bed, inShade, records.plot.northBearingDeg),
    };
  });
}

function drinkersOf(bed: Bed, records: PlotRecords, thirstPct: number): Drinker[] {
  const all = rootZones(records).flatMap(({ kind, id }) =>
    // This share is of what the crops and that one plant use, so they do not just add up.
    bedsDrawnOnBy(id, [bed], records).map(({ sharePct }) => ({
      kind,
      id,
      uptake: sharePct / (100 - sharePct),
    })),
  );
  const sum = all.reduce((total, { uptake }) => total + uptake, 0);
  return all
    .map(({ kind, id, uptake }) => ({ kind, id, pct: (thirstPct * uptake) / sum }))
    .sort((a, b) => b.pct - a.pct);
}

function standingIn(bed: Bed, ground: Rect, { records, frost: open, today }: Around): Standing[] {
  const { plantings, harvests, crop: cropOf, variety: varietyOf } = records;
  const frost = frostUnderCover(open, bed.cover);
  return plantings.flatMap((row) => {
    const crop = cropOf(row.cropId);
    if (row.bedId !== bed.id || !crop) return [];
    const variety = varietyOf(row.cropId, row.varietyId);
    const ctx = { crop, variety, frost, today };
    const period = groundPeriod(withHarvests(row, harvests), ctx);
    if (!period || (period.until !== null && period.until <= today)) return [];
    return {
      plantingId: row.id,
      row,
      crop,
      variety,
      group: countsAs(crop),
      ...(row.region && { region: row.region }),
      mask: maskOf(ground, row.region),
      from: period.from ?? '',
      until: period.until ?? FOR_GOOD,
    };
  });
}

function watersNear(
  beds: readonly Bed[],
  { structures }: PlotRecords,
): Map<string, NonNullable<Site['water']>> {
  const sources = structures.filter(({ kind }) => kind === 'waterbutt' || kind === 'tap');
  const nearest = beds.flatMap((bed) => {
    const middle = centroid(bed.shape);
    const [first] = sources
      .map(({ id, shape }) => ({ id, cm: distanceToShape(shape, middle) }))
      .sort((a, b) => a.cm - b.cm);
    return first ? [{ bedId: bed.id, structureId: first.id, cm: first.cm }] : [];
  });
  const all = nearest.map(({ cm }) => cm);
  const [near, far] = [Math.min(...all), Math.max(...all)];
  return new Map(
    nearest.map(({ bedId, structureId, cm }) => [
      bedId,
      { structureId, far: far > near ? (cm - near) / (far - near) : 0 },
    ]),
  );
}

/** Where the shadow of a tall crop falls in the middle of the day in spring and late summer. */
const SHADOW_CM = 200;
/** Fine enough for a share of a bed. */
const SHADOW_CELLS = 12;

/** The share of a bed's own area that its shadow takes from the beds to the north of it. */
function shadeBehind(bed: Bed, beds: readonly Bed[], northBearingDeg: number): number {
  const north = towards(0, northBearingDeg);
  const shadow = translate(bed.shape, north.x * SHADOW_CM, north.y * SHADOW_CM);
  const shaded = beds
    .filter(({ id, shape }) => id !== bed.id && overlaps(shape, shadow))
    .reduce((sum, { shape }) => sum + intersectionArea(shape, shadow, SHADOW_CELLS), 0);
  return Math.min(1, shaded / Math.max(1, area(bed.shape)));
}
