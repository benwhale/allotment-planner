/** Everything that the journal saves. Each call is one step that can be undone, and returns its id. */
import { type Repo, repo, type Tx } from '@/db';
import { isLifted } from '@/domain/schedule';
import type { Crop, Harvest, ISODate, Note, ProblemLog } from '@/domain/types';
import type { NewPhoto } from '@/services/photos';
import type { Place } from './model/entries';

type Saved = Promise<number | null>;
type On = { repo: Repo };

/** A photo that is in the journal already, or one that was just chosen. */
export type PhotoDraft = { id: string } | { key: string; photo: NewPhoto };

/** Where it belongs. All of them are said, so that a change takes the others away. */
const placed = (place: Place | null) => ({
  bedId: place && 'bedId' in place ? place.bedId : undefined,
  treeId: place && 'treeId' in place ? place.treeId : undefined,
});

/** Keeps the new ones, forgets those that were taken away, and says which there are now. */
async function savePhotos(
  tx: Tx,
  drafts: readonly PhotoDraft[],
  before: readonly string[] = [],
): Promise<string[] | undefined> {
  const ids: string[] = [];
  for (const draft of drafts) {
    ids.push('id' in draft ? draft.id : (await tx.add('photos', draft.photo)).id);
  }
  await dropPhotos(
    tx,
    before.filter((id) => !ids.includes(id)),
  );
  return ids.length > 0 ? ids : undefined;
}

async function dropPhotos(tx: Tx, ids: readonly string[] = []): Promise<void> {
  for (const id of ids) if (await tx.get('photos', id)) await tx.remove('photos', id);
}

export interface NoteDraft {
  date: ISODate;
  text: string;
  place: Place | null;
  /** More places that a new one is written down for as well. */
  also?: readonly Place[];
  photos: readonly PhotoDraft[];
}

export async function saveNote(
  label: string,
  { date, text, place, also = [], photos }: NoteDraft,
  before?: Note,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    for (const where of before ? [place] : [place, ...also]) {
      // Each has its own copy of the photos, so that one can be deleted without the others.
      const photoIds = await savePhotos(tx, photos, before?.photoIds);
      const fields = { date, text, ...placed(where), photoIds };
      if (before) await tx.update('notes', before.id, fields);
      else await tx.add('notes', fields);
    }
  });
  return historyId;
}

export interface ProblemDraft
  extends Pick<ProblemLog, 'date' | 'title' | 'severity' | 'problemId' | 'plantingId' | 'notes'> {
  place: Place;
  /** More places that a new one is logged for as well, each with the plants that have it there. */
  also?: readonly { place: Place; plantingId?: string | undefined }[];
  photos: readonly PhotoDraft[];
  isOver?: boolean;
}

export async function saveProblem(
  label: string,
  { place, also = [], photos, isOver, ...said }: ProblemDraft,
  today: ISODate,
  before?: ProblemLog,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const { problemId, plantingId, notes, ...rest } = said;
    const resolvedAt = isOver ? (before?.resolvedAt ?? today) : undefined;
    const first = { place, plantingId };
    for (const where of before ? [first] : [first, ...also]) {
      const photoIds = await savePhotos(tx, photos, before?.photoIds);
      const fields = {
        ...rest,
        problemId,
        plantingId: where.plantingId,
        notes,
        ...placed(where.place),
        photoIds,
        resolvedAt,
      };
      if (before) await tx.update('problemLogs', before.id, fields);
      else await tx.add('problemLogs', fields);
    }
  });
  return historyId;
}

export async function removeEntry(
  label: string,
  table: 'notes' | 'problemLogs',
  { id, photoIds }: Pick<Note, 'id' | 'photoIds'>,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    await dropPhotos(tx, photoIds);
    await tx.remove(table, id);
  });
  return historyId;
}

export async function changeHarvest(
  label: string,
  harvest: Harvest,
  fields: Pick<Harvest, 'date' | 'quantity'>,
  crop: Crop | undefined,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    await tx.update('harvests', harvest.id, fields);
    await moveClearing(tx, harvest, fields.date, crop);
  });
  return historyId;
}

/** When it was logged as the last of it, there may be more to come after all. */
export async function removeHarvest(
  label: string,
  harvest: Harvest,
  crop: Crop | undefined,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    await tx.remove('harvests', harvest.id);
    await moveClearing(tx, harvest, undefined, crop);
  });
  return historyId;
}

/**
 * The last of a crop that is lifted cleared its ground on the same day (`logStage`), so that day
 * goes with it. The ground of any other crop was cleared by hand, and stays so. The repository looks after the day of the last harvest itself.
 */
async function moveClearing(
  tx: Tx,
  was: Harvest,
  date: ISODate | undefined,
  crop: Crop | undefined,
): Promise<void> {
  if (!crop || !isLifted(crop)) return;
  const planting = was.final && was.plantingId && (await tx.get('plantings', was.plantingId));
  if (!planting || planting.actual.clear !== was.date) return;
  const { clear: _, ...actual } = planting.actual;
  await tx.update('plantings', planting.id, { actual: date ? { ...actual, clear: date } : actual });
}
