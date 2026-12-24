/**
 * Compares a file of records with the plot, and says what adding it would change. What is on the
 * plot already stays as it is: a record that is there gets only what it lacks, so a file can be
 * added twice without doubles, and nothing that the user entered is overwritten.
 */
import type { NewRecord, RecordPatch } from '@/db';
import { daysBetween } from '@/domain/dates';
import { clipRegion, localBedShape, overlapFraction } from '@/domain/geometry';
import { isOnlyAYear } from '@/domain/rotation';
import type { Amendment, Area, Bed, Crop, Planting, Structure } from '@/domain/types';
import type { AreaEntry, LedgerEntry, PlantingEntry, RecordsFile, StructureEntry } from './file';

export type Entry =
  | { table: 'plantings'; entry: PlantingEntry; crop: Crop | undefined }
  | { table: 'amendments'; entry: LedgerEntry }
  | { table: 'areas'; entry: AreaEntry }
  | { table: 'structures'; entry: StructureEntry }
  | { table: 'gone'; entry: RecordsFile['gone'][number] };

/** What a planting that is there already can still get. */
export type Gain = 'place' | 'count' | 'dates' | 'variety' | 'note';

export type Change =
  | { op: 'add'; table: 'plantings'; data: NewRecord<'plantings'> }
  | { op: 'add'; table: 'amendments'; data: NewRecord<'amendments'> }
  | { op: 'add'; table: 'areas'; data: NewRecord<'areas'> }
  | { op: 'add'; table: 'structures'; data: NewRecord<'structures'> }
  | { op: 'fill'; id: string; patch: RecordPatch<'plantings'>; gains: Gain[] }
  | { op: 'remove'; table: 'areas' | 'structures'; id: string };

export type Outcome =
  | { state: 'change'; change: Change }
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
  plotId: string;
  beds: readonly Bed[];
  plantings: readonly Planting[];
  amendments: readonly Amendment[];
  areas: readonly Area[];
  structures: readonly Structure[];
  crops: (cropId: string) => Crop | undefined;
}

/** Two lines of one kind this close together are about the same thing: the dates are often guesses. */
const SAME_JOB_DAYS = 120;
/** Two things of one kind that share this much ground are one. */
const SAME_THING = 0.3;

const known: Outcome = { state: 'known' };
const noBed: Outcome = { state: 'stuck', why: 'no-bed' };
const changing = (change: Change): Outcome => ({ state: 'change', change });
const sameName = (a = '', b = '') => a.trim().toLowerCase() === b.trim().toLowerCase();

export function planRecords(file: RecordsFile, plot: PlotRecords): Item[] {
  const bedOf = (name: string) => plot.beds.find((b) => sameName(b.name, name));
  /** Each record on the plot answers to one entry: two courgettes are two plantings. */
  const taken = new Set<string>();
  const take = <T extends { id: string }>(rows: readonly T[], isIt: (row: T) => boolean) => {
    const row = rows.find((r) => !taken.has(r.id) && isIt(r));
    if (row) taken.add(row.id);
    return row;
  };

  const planting = (entry: PlantingEntry): Outcome => {
    const bed = bedOf(entry.bed);
    if (!bed) return noBed;
    const crop = plot.crops(entry.cropId);
    if (!crop?.methods.some((m) => m.id === entry.methodId)) {
      return { state: 'stuck', why: 'no-crop' };
    }
    const data = plantingRow(entry, bed);
    const alike = (row: Planting) =>
      row.bedId === bed.id && row.cropId === entry.cropId && row.seasonYear === entry.seasonYear;
    const row =
      take(plot.plantings, (r) => alike(r) && sameName(r.varietyName, entry.varietyName)) ??
      take(plot.plantings, (r) => alike(r) && !(r.varietyName && entry.varietyName));
    if (!row) return changing({ op: 'add', table: 'plantings', data });
    const { patch, gains } = whatItLacks(row, data);
    return gains.length > 0 ? changing({ op: 'fill', id: row.id, patch, gains }) : known;
  };

  const line = ({ bed: name, ...entry }: LedgerEntry): Outcome => {
    const bed = bedOf(name);
    if (!bed) return noBed;
    if (entry.kind === 'covered' && bed.cover === entry.cover) return known;
    const row = take(
      plot.amendments,
      (a) =>
        a.bedId === bed.id &&
        a.kind === entry.kind &&
        a.cover === entry.cover &&
        a.mulch === entry.mulch &&
        Math.abs(daysBetween(a.date, entry.date)) <= SAME_JOB_DAYS,
    );
    if (row) return known;
    return changing({ op: 'add', table: 'amendments', data: { ...entry, bedId: bed.id } });
  };

  const isThere = (rows: readonly (Area | Structure)[], entry: AreaEntry | StructureEntry) =>
    take(
      rows,
      (r) =>
        r.kind === entry.kind &&
        (sameName(r.name, entry.name) || overlapFraction(entry.shape, r.shape) > SAME_THING),
    ) !== undefined;

  const { plotId } = plot;
  // Ground goes under what is drawn on it, and structures go on top.
  const lowest = Math.min(0, ...plot.areas.map((a) => a.z));
  const highest = Math.max(0, ...plot.structures.map((s) => s.z));
  const goneRow = ({ table, name }: RecordsFile['gone'][number]) =>
    plot[table].find((r) => sameName(r.name, name));

  return [
    ...file.gone.map((entry, i): Item => {
      const row = goneRow(entry);
      const { table } = entry;
      const outcome = row ? changing({ op: 'remove', table, id: row.id }) : known;
      return { key: `gone-${i}`, bed: null, table: 'gone', entry, ...outcome };
    }),
    ...file.areas.map((entry, i): Item => {
      const data = { ...entry, plotId, z: lowest - 1 - i };
      const outcome = isThere(plot.areas, entry)
        ? known
        : changing({ op: 'add', table: 'areas', data });
      return { key: `area-${i}`, bed: null, table: 'areas', entry, ...outcome };
    }),
    ...file.structures.map((entry, i): Item => {
      const data = { ...entry, plotId, z: highest + 1 + i };
      const outcome = isThere(plot.structures, entry)
        ? known
        : changing({ op: 'add', table: 'structures', data });
      return { key: `structure-${i}`, bed: null, table: 'structures', entry, ...outcome };
    }),
    ...file.plantings.map((entry, i): Item => {
      const crop = plot.crops(entry.cropId);
      return {
        key: `planting-${i}`,
        bed: entry.bed,
        table: 'plantings',
        entry,
        crop,
        ...planting(entry),
      };
    }),
    ...file.ledger.map((entry, i): Item => {
      return { key: `line-${i}`, bed: entry.bed, table: 'amendments', entry, ...line(entry) };
    }),
  ];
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

function whatItLacks(
  row: Planting,
  entry: NewRecord<'plantings'>,
): { patch: RecordPatch<'plantings'>; gains: Gain[] } {
  const patch: RecordPatch<'plantings'> = {};
  const gains: Gain[] = [];
  if (!row.region && entry.region) {
    patch.region = entry.region;
    gains.push('place');
  }
  if (row.plantCount === undefined && entry.plantCount !== undefined) {
    patch.plantCount = entry.plantCount;
    gains.push('count');
  }
  if (isOnlyAYear(row)) {
    // Its one date only stands for the end of that year.
    patch.methodId = entry.methodId;
    patch.actual = entry.actual;
    if (!isOnlyAYear(entry)) gains.push('dates');
  } else if (row.methodId === entry.methodId && !row.actual.clear && !row.failed) {
    const actual = { ...entry.actual, ...row.actual };
    if (Object.keys(actual).length > Object.keys(row.actual).length) {
      patch.actual = actual;
      gains.push('dates');
    }
  }
  if (!row.varietyName && !row.varietyId && entry.varietyName) {
    patch.varietyId = entry.varietyId;
    patch.varietyName = entry.varietyName;
    gains.push('variety');
  }
  if (entry.notes && !row.notes?.includes(entry.notes)) {
    patch.notes = [row.notes, entry.notes].filter(Boolean).join(' ');
    gains.push('note');
  }
  return { patch, gains };
}
