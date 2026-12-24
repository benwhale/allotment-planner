/**
 * Compares a file of records with the plot, and says what adding it would change. What is on the
 * plot already stays as it is: a record that is there gets only what it lacks, so a file can be
 * added twice without doubles, and nothing that the user entered is overwritten. Where it is not
 * clear whether two records are the same, the user decides.
 */
import type { NewRecord, RecordPatch } from '@/db';
import { daysBetween } from '@/domain/dates';
import { bounds, clipRegion, localBedShape, overlapFraction } from '@/domain/geometry';
import { isOnlyAYear } from '@/domain/rotation';
import type {
  Amendment,
  Area,
  Bed,
  Crop,
  ISODate,
  Planting,
  Plot,
  Shape,
  StageKey,
  Structure,
} from '@/domain/types';
import type { AreaEntry, LedgerEntry, PlantingEntry, RecordsFile, StructureEntry } from './file';

export type Entry =
  | { table: 'plantings'; entry: PlantingEntry; crop: Crop | undefined }
  | { table: 'amendments'; entry: LedgerEntry }
  | { table: 'areas'; entry: AreaEntry }
  | { table: 'structures'; entry: StructureEntry }
  | { table: 'gone'; entry: RecordsFile['gone'][number] };

/** What a planting that is there already can still get. */
export type Gain = 'place' | 'count' | 'dates' | 'variety' | 'failure' | 'note';

export type Change =
  | { op: 'add'; table: 'plantings'; data: NewRecord<'plantings'> }
  | { op: 'add'; table: 'amendments'; data: NewRecord<'amendments'> }
  | { op: 'add'; table: 'areas'; data: NewRecord<'areas'> }
  | { op: 'add'; table: 'structures'; data: NewRecord<'structures'> }
  | { op: 'fill'; id: string; patch: RecordPatch<'plantings'>; gains: Gain[] }
  | { op: 'remove'; table: 'areas' | 'structures'; id: string };

export type Outcome =
  | {
      state: 'change';
      change: Change;
      /** The plot has something much like it, so it is left out unless the user wants it. */
      isDoubtful?: boolean;
      /** What it would stand on, by name: the plot was rearranged since. Null = off the plot. */
      standsOn?: string | null;
    }
  /** There is nothing left to add of it. */
  | { state: 'known' }
  | { state: 'stuck'; why: 'no-bed' | 'no-crop' };

export type Item = Entry & {
  /** Stays the same while the plot changes. */
  key: string;
  /** The bed it is about. Null = the layout of the plot. */
  bed: string | null;
} & Outcome;

export interface PlotRecords {
  plot: Pick<Plot, 'id' | 'widthCm' | 'heightCm'>;
  beds: readonly Bed[];
  plantings: readonly Planting[];
  amendments: readonly Amendment[];
  areas: readonly Area[];
  structures: readonly Structure[];
  crops: (cropId: string) => Crop | undefined;
}

/** Two sowings of a crop that started further apart than this are two. The dates are often guesses. */
const SAME_SOWING_DAYS = 45;
/** Two lines of one kind this close together are about the same work… */
const SAME_WORK_DAYS = 30;
/** …and up to here they may be. */
const MAYBE_SAME_WORK_DAYS = 120;
/** Two things of one kind that share this much ground are one. */
const SAME_THING = 0.3;
/** Less than this is only touching. */
const TOUCHING = 0.05;

const known: Outcome = { state: 'known' };
const noBed: Outcome = { state: 'stuck', why: 'no-bed' };
const noCrop: Outcome = { state: 'stuck', why: 'no-crop' };
const sameName = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();
const changing = (change: Change, isDoubtful = false): Outcome => ({
  state: 'change',
  change,
  ...(isDoubtful && { isDoubtful }),
});

/**
 * Finds the record on the plot for each entry, the closest pairs first, so that it does not matter
 * what order either is in. `distance` is null for two that cannot be the same.
 */
function pairUp<E, R>(
  entries: readonly E[],
  rows: readonly R[],
  distance: (entry: E, row: R) => number | null,
): Map<E, R> {
  const pairs = entries
    .flatMap((entry) => rows.map((row) => ({ entry, row, apart: distance(entry, row) })))
    .filter((pair): pair is typeof pair & { apart: number } => pair.apart !== null)
    .sort((a, b) => a.apart - b.apart);
  const found = new Map<E, R>();
  const taken = new Set<R>();
  for (const { entry, row } of pairs) {
    if (found.has(entry) || taken.has(row)) continue;
    found.set(entry, row);
    taken.add(row);
  }
  return found;
}

export function planRecords(file: RecordsFile, records: PlotRecords): Item[] {
  const { plot, beds, plantings, amendments, crops } = records;
  const bedOf = (name: string) => beds.find((b) => sameName(b.name, name));

  const isAlike = (entry: PlantingEntry, row: Planting) =>
    row.cropId === entry.cropId &&
    row.bedId === bedOf(entry.bed)?.id &&
    (row.seasonYear === entry.seasonYear || crops(entry.cropId)?.lifecycle === 'perennial');
  const rowsOf = pairUp(file.plantings, plantings, (entry, row) =>
    isAlike(entry, row) ? sowingsApart(entry, row, crops(entry.cropId)) : null,
  );
  const planting = (entry: PlantingEntry): Outcome => {
    const bed = bedOf(entry.bed);
    if (!bed) return noBed;
    if (!crops(entry.cropId)?.methods.some((m) => m.id === entry.methodId)) return noCrop;
    const data = plantingRow(entry, bed);
    const row = rowsOf.get(entry);
    if (row) {
      const isShared = Boolean(row.hostId) || plantings.some((p) => p.hostId === row.id);
      const { patch, gains } = whatItLacks(row, data, isShared);
      return gains.length > 0 ? changing({ op: 'fill', id: row.id, patch, gains }) : known;
    }
    // Two varieties side by side are two crops. The same one twice may be a slip.
    const isMaybeThere = plantings.some(
      (p) => isAlike(entry, p) && !areOtherVarieties(entry, p) && ![...rowsOf.values()].includes(p),
    );
    return changing({ op: 'add', table: 'plantings', data }, isMaybeThere);
  };

  const workApart = (entry: LedgerEntry, row: Amendment): number | null =>
    row.bedId === bedOf(entry.bed)?.id &&
    row.kind === entry.kind &&
    row.cover === entry.cover &&
    row.mulch === entry.mulch
      ? Math.abs(daysBetween(row.date, entry.date))
      : null;
  const linesOf = pairUp(file.ledger, amendments, (entry, row) => {
    const days = workApart(entry, row);
    return days !== null && days <= SAME_WORK_DAYS ? days : null;
  });
  const line = (entry: LedgerEntry): Outcome => {
    const bed = bedOf(entry.bed);
    if (!bed) return noBed;
    if (linesOf.has(entry)) return known;
    if (entry.kind === 'covered' && bed.cover === entry.cover) return known;
    const isMaybeThere = amendments.some((row) => {
      const days = workApart(entry, row);
      return days !== null && days <= MAYBE_SAME_WORK_DAYS && ![...linesOf.values()].includes(row);
    });
    const { bed: _, ...data } = entry;
    const add = { op: 'add', table: 'amendments', data: { ...data, bedId: bed.id } } as const;
    return changing(add, isMaybeThere);
  };

  const goneRow = ({ table, name }: RecordsFile['gone'][number]) =>
    records[table].find((r) => sameName(r.name, name));
  const going = new Set(file.gone.map((entry) => goneRow(entry)?.id));
  const areas = records.areas.filter((a) => !going.has(a.id));
  const structures = records.structures.filter((s) => !going.has(s.id));
  const thingsApart = (entry: AreaEntry | StructureEntry, row: Area | Structure) => {
    if (row.kind !== entry.kind) return null;
    if (sameName(row.name, entry.name)) return 0;
    return overlapFraction(entry.shape, row.shape) > SAME_THING ? 1 : null;
  };
  const areaOf = pairUp(file.areas, areas, thingsApart);
  const structureOf = pairUp(file.structures, structures, thingsApart);
  /** One of its kind stands elsewhere: the user may have drawn it already, or moved it. */
  const isElsewhere = ({ kind }: StructureEntry) =>
    kind !== 'other' &&
    structures.some((s) => s.kind === kind && ![...structureOf.values()].includes(s));

  // Ground goes under what is drawn on it, and structures go on top.
  const lowest = Math.min(0, ...records.areas.map((a) => a.z));
  const highest = Math.max(0, ...records.structures.map((s) => s.z));
  const base = { plotId: plot.id };

  return [
    ...file.gone.map((entry, i): Item => {
      const row = goneRow(entry);
      const { table } = entry;
      const outcome = row ? changing({ op: 'remove', table, id: row.id }) : known;
      return { key: `gone-${i}`, bed: null, table: 'gone', entry, ...outcome };
    }),
    ...file.areas.map((entry, i): Item => {
      const data = { ...entry, ...base, z: lowest - 1 - i };
      const outcome = areaOf.has(entry) ? known : changing({ op: 'add', table: 'areas', data });
      return { key: `area-${i}`, bed: null, table: 'areas', entry, ...outcome };
    }),
    ...file.structures.map((entry, i): Item => {
      const key = `structure-${i}`;
      const about = { key, bed: null, table: 'structures', entry } as const;
      if (structureOf.has(entry)) return { ...about, state: 'known' };
      const standsOn = inTheWay(entry.shape, plot, [...beds, ...structures]);
      const data = {
        ...entry,
        ...base,
        z: highest + 1 + i,
        ...(standsOn !== undefined && { needsConfirm: true }),
      };
      return {
        ...about,
        ...changing({ op: 'add', table: 'structures', data }, isElsewhere(entry)),
        ...(standsOn !== undefined && { standsOn }),
      };
    }),
    ...file.plantings.map((entry, i): Item => {
      return {
        key: `planting-${i}`,
        bed: entry.bed,
        table: 'plantings',
        entry,
        crop: crops(entry.cropId),
        ...planting(entry),
      };
    }),
    ...file.ledger.map((entry, i): Item => {
      return { key: `line-${i}`, bed: entry.bed, table: 'amendments', entry, ...line(entry) };
    }),
  ];
}

/** What a new thing would stand on, null when that is off the plot, undefined when it is clear. */
function inTheWay(
  shape: Shape,
  { widthCm, heightCm }: PlotRecords['plot'],
  others: readonly { name: string; shape: Shape }[],
): string | null | undefined {
  const { x, y, w, h } = bounds(shape);
  if (x < 0 || y < 0 || x + w > widthCm || y + h > heightCm) return null;
  return others.find(
    (o) => overlapFraction(shape, o.shape) > TOUCHING || overlapFraction(o.shape, shape) > TOUCHING,
  )?.name;
}

// ── Plantings ────────────────────────────────────────────────────────────────

type Dates = Planting['actual'];

/** In the order in which they come. */
const STAGES: readonly StageKey[] = [
  'sowIndoors',
  'prickOut',
  'hardenOff',
  'sowDirect',
  'plantOut',
  'firstHarvest',
  'lastHarvest',
  'clear',
];

function isInOrder(dates: Dates): boolean {
  const days = STAGES.flatMap((stage) => dates[stage] ?? []);
  return days.every((day, i) => i === 0 || (days[i - 1] as ISODate) <= day);
}

const areOtherVarieties = (
  a: Pick<Planting, 'varietyName'>,
  b: Pick<Planting, 'varietyName'>,
): boolean => Boolean(a.varietyName && b.varietyName) && !sameName(a.varietyName, b.varietyName);

const STARTS = ['plantOut', 'sowDirect', 'sowIndoors'] as const;

/** One was over before the other began, or may have been. */
function areInTurn(entry: PlantingEntry, row: Planting, staysForYears: boolean): boolean {
  const startOf = ({ actual }: { actual: Dates }) =>
    STARTS.flatMap((stage) => actual[stage] ?? []).sort()[0];
  const [ours, theirs] = [startOf(entry), startOf(row)];
  const isStanding = !row.actual.clear && !row.failed;
  const hasEnded = entry.actual.clear || (staysForYears && entry.failed);
  // Nobody knows since when it has been there, so an end must not be put to it.
  if (hasEnded && isStanding && !theirs && !row.plan.sowDirect && !row.plan.plantOut) {
    return true;
  }
  if (entry.actual.clear && theirs && entry.actual.clear <= theirs) return true;
  return Boolean(ours && row.actual.clear && !isOnlyAYear(row) && row.actual.clear <= ours);
}

const areSideBySide = (a: Shape | undefined, b: Shape | undefined): boolean =>
  a !== undefined &&
  b !== undefined &&
  Math.max(overlapFraction(a, b), overlapFraction(b, a)) < 0.1;

/** More than any number of days counts for. */
const OTHER_NAME = 100_000;

/**
 * How unlike an entry and a planting of the same crop, bed and season are: by variety first, and
 * then by the days between their starts. Null when they are two plantings.
 */
function sowingsApart(entry: PlantingEntry, row: Planting, crop: Crop | undefined): number | null {
  if (areOtherVarieties(entry, row) || areSideBySide(entry.region, row.region)) return null;
  const staysForYears = crop?.lifecycle === 'perennial';
  if (areInTurn(entry, row, staysForYears)) return null;
  if (!isOnlyAYear(row) && !isInOrder({ ...entry.actual, ...row.actual })) return null;
  const variety = sameName(entry.varietyName, row.varietyName) ? 0 : OTHER_NAME;
  const stage = STARTS.find((s) => entry.actual[s] && (row.actual[s] ?? row.plan[s]));
  const [ours, theirs] = stage
    ? [entry.actual[stage], row.actual[stage] ?? row.plan[stage]?.from]
    : [];
  const days = ours && theirs ? Math.abs(daysBetween(ours, theirs)) : SAME_SOWING_DAYS;
  // Of one that stays for years people know the day less well, but one that is over is told apart.
  const isOver = [entry, row].some((p) => p.actual.clear || p.failed);
  return days <= SAME_SOWING_DAYS || (staysForYears && !isOver) ? variety + days : null;
}

function plantingRow(
  { bed: _, region, ...entry }: PlantingEntry,
  bed: Bed,
): NewRecord<'plantings'> {
  // The bed may have been made smaller since. What is off it altogether gets the whole bed.
  const ground = region && clipRegion(region, localBedShape(bed.shape));
  return {
    ...entry,
    ...(ground && { region: ground }),
    ...(region && ground !== region && { needsConfirm: true }),
    plotId: bed.plotId,
    bedId: bed.id,
    plan: {},
    seed: Math.floor(Math.random() * 2 ** 31),
  };
}

/** The dates that a planting gets, or null when there are none to add. */
function datesFor(row: Planting, entry: NewRecord<'plantings'>): Dates | null {
  if (isOnlyAYear(row)) {
    // Its one date stands for the end of that year, so a real one takes its place.
    const dates = { ...row.actual, ...entry.actual };
    const isNews = !isOnlyAYear(entry) && Object.keys(entry.actual).length > 0;
    return isNews && isInOrder(dates) ? dates : null;
  }
  if (row.methodId !== entry.methodId || row.actual.clear || row.failed) return null;
  const dates = { ...entry.actual, ...row.actual };
  const isNews = Object.keys(dates).length > Object.keys(row.actual).length;
  return isNews && isInOrder(dates) ? dates : null;
}

function whatItLacks(
  row: Planting,
  entry: NewRecord<'plantings'>,
  /** Among other crops, which all have the same place. */
  isShared: boolean,
): { patch: RecordPatch<'plantings'>; gains: Gain[] } {
  const patch: RecordPatch<'plantings'> = {};
  const gains: Gain[] = [];
  if (!row.region && entry.region && !isShared) {
    patch.region = entry.region;
    gains.push('place');
  }
  if (row.plantCount === undefined && entry.plantCount !== undefined) {
    patch.plantCount = entry.plantCount;
    gains.push('count');
  }
  const dates = datesFor(row, entry);
  if (dates) {
    patch.actual = dates;
    patch.methodId = entry.methodId;
    gains.push('dates');
  }
  if (entry.needsConfirm && gains.length > 0) patch.needsConfirm = true;
  if (!row.varietyName && !row.varietyId && entry.varietyName) {
    patch.varietyId = entry.varietyId;
    patch.varietyName = entry.varietyName;
    gains.push('variety');
  }
  if (entry.failed && !row.failed && (isOnlyAYear(row) || !row.actual.clear)) {
    patch.failed = true;
    gains.push('failure');
  }
  if (entry.notes && !row.notes?.includes(entry.notes)) {
    patch.notes = [row.notes, entry.notes].filter(Boolean).join(' ');
    gains.push('note');
  }
  return { patch, gains };
}
