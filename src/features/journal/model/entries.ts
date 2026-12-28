/** Everything that was written down about the plot, as one story, the latest first. */
import type { Catalogue } from '@/data/crops';
import { amendmentName, capital } from '@/domain/reasons';
import { amountWords } from '@/domain/results';
import { cropNoun, isRoughly } from '@/domain/schedule';
import type {
  Amendment,
  Bed,
  Harvest,
  ISODate,
  Note,
  Planting,
  ProblemLog,
  StageKey,
  Tree,
} from '@/domain/types';
import { causeWords } from '@/services/ending/causes';

export interface JournalRecords {
  library: Catalogue;
  beds: readonly Bed[];
  trees: readonly Tree[];
  plantings: readonly Planting[];
  harvests: readonly Harvest[];
  amendments: readonly Amendment[];
  problemLogs: readonly ProblemLog[];
  notes: readonly Note[];
  /** What is no longer on the plot. What was written about it still stands. */
  removed?: {
    beds: readonly Bed[];
    trees: readonly Tree[];
    plantings: readonly Planting[];
  };
}

/** Beds, trees and plantings by id, with those that were removed. */
export function everything({ beds, trees, plantings, removed }: Things) {
  const byId = <T extends { id: string }>(now: readonly T[], before: readonly T[] = []) =>
    new Map([...before, ...now].map((row) => [row.id, row]));
  return {
    bedOf: byId(beds, removed?.beds),
    treeOf: byId(trees, removed?.trees),
    plantingOf: byId(plantings, removed?.plantings),
  };
}
export type Things = Pick<JournalRecords, 'beds' | 'trees' | 'plantings' | 'removed'>;

/** A bed or a tree. */
export type Place = { bedId: string } | { treeId: string };

export type EntryKind = 'harvest' | 'problem' | 'note' | 'soil' | 'growing';

export interface Entry {
  key: string;
  kind: EntryKind;
  /** The record behind it. */
  id: string;
  date: ISODate;
  /** The date is only about right. */
  isRough?: boolean;
  title: string;
  detail: string;
  bedId?: string | undefined;
  treeId?: string | undefined;
  photoIds: readonly string[];
}

/** 'Some', for how bad a problem is. */
export const SEVERITY = { 1: 'A few', 2: 'Some', 3: 'Bad' } as const;

const STAGES: Partial<Record<StageKey, string>> = {
  sowIndoors: 'sown indoors',
  sowDirect: 'sown',
  plantOut: 'planted out',
  clear: 'cleared',
};

const sentences = (parts: readonly (string | false | undefined)[]): string =>
  parts
    .filter((part): part is string => Boolean(part))
    .map((part) => (/[.!?…]$/.test(part) ? part : `${part}.`))
    .join(' ');

/** Newest first. On one day the order is that of writing, the latest on top. */
export function entriesOf(records: JournalRecords): Entry[] {
  const { library, plantings } = records;
  const { bedOf, treeOf, plantingOf } = everything(records);
  const nounOf = (cropId: string | undefined): string | undefined => {
    const crop = cropId === undefined ? undefined : library.crop(cropId);
    return crop && cropNoun(crop);
  };

  type About = {
    bedId?: string | undefined;
    plantingId?: string | undefined;
    treeId?: string | undefined;
  };
  const about = ({ bedId, plantingId, treeId }: About) => {
    const planting = plantingOf.get(plantingId ?? '');
    const tree = treeOf.get(treeId ?? '');
    const bed = bedOf.get(bedId ?? planting?.bedId ?? '');
    return {
      noun: nounOf(planting?.cropId ?? tree?.cropId),
      place: tree?.name ?? bed?.name,
      ids: { bedId: bed?.id, treeId: tree?.id },
    };
  };

  const found: (Entry & { writtenAt: number })[] = [];

  for (const row of records.harvests) {
    const { noun, place, ids } = about(row);
    found.push({
      ...ids,
      key: `harvest:${row.id}`,
      kind: 'harvest',
      id: row.id,
      date: row.date,
      title: `Picked ${noun ?? 'a harvest'}`,
      detail: sentences([
        capital(amountWords(row.quantity)),
        place,
        row.final && 'The last of them',
        row.notes,
      ]),
      photoIds: [],
      writtenAt: row.createdAt,
    });
  }
  for (const row of records.problemLogs) {
    const { noun, place, ids } = about(row);
    found.push({
      ...ids,
      key: `problem:${row.id}`,
      kind: 'problem',
      id: row.id,
      date: row.date,
      title: noun && !row.treeId ? `${row.title} on the ${noun}` : row.title,
      detail: sentences([SEVERITY[row.severity], place, row.resolvedAt && 'It is over', row.notes]),
      photoIds: row.photoIds ?? [],
      writtenAt: row.createdAt,
    });
  }
  for (const row of records.notes) {
    const { place, ids } = about(row);
    found.push({
      ...ids,
      key: `note:${row.id}`,
      kind: 'note',
      id: row.id,
      date: row.date,
      title: place ? `Note on ${place}` : 'Note',
      detail: row.text,
      photoIds: row.photoIds ?? [],
      writtenAt: row.createdAt,
    });
  }
  for (const row of records.amendments) {
    const { place, ids } = about(row);
    found.push({
      ...ids,
      key: `soil:${row.id}`,
      kind: 'soil',
      id: row.id,
      date: row.date,
      ...(row.about && { isRough: true }),
      title: amendmentName(row.kind),
      detail: sentences([
        place,
        row.ph !== undefined && `pH ${row.ph.toFixed(1)}`,
        row.material && capital(row.material),
        row.amount,
        row.notes,
      ]),
      photoIds: [],
      writtenAt: row.createdAt,
    });
  }
  for (const row of plantings) {
    const { noun, place, ids } = about({ plantingId: row.id });
    if (!noun) continue;
    for (const [stage, words] of Object.entries(STAGES)) {
      const date = row.actual[stage as StageKey];
      if (!date) continue;
      const hasFailed = stage === 'clear' && row.failed;
      found.push({
        ...ids,
        key: `growing:${row.id}:${stage}`,
        kind: 'growing',
        id: row.id,
        date,
        ...(isRoughly(row, stage as StageKey) && { isRough: true }),
        title: `${capital(noun)} ${hasFailed ? 'failed' : words}`,
        detail: sentences([
          hasFailed && causeWords(row.failedWhy),
          hasFailed && row.failedWhy?.note,
          row.varietyName,
          place,
        ]),
        photoIds: [],
        writtenAt: row.createdAt,
      });
    }
  }
  return found
    .sort((a, b) => b.date.localeCompare(a.date) || b.writtenAt - a.writtenAt)
    .map(({ writtenAt: _, ...entry }) => entry);
}

export const isAt = (entry: Entry, place: Place): boolean =>
  'treeId' in place ? entry.treeId === place.treeId : entry.bedId === place.bedId;
