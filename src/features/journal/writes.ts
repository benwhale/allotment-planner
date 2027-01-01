/** Everything that the journal saves. Each call is one step that can be undone, and returns its id. */
import { type Repo, repo, type Tx } from '@/db';
import { isLifted } from '@/domain/schedule';
import type { Crop, Harvest, ISODate, Note, ProblemLog } from '@/domain/types';
import { dropPhotos, type PhotoChange, savePhotos } from '@/services/photos/drafts';
import type { Place } from './model/entries';

type Saved = Promise<number | null>;
type On = { repo: Repo };

/** Where it belongs. All of them are said, so that a change takes the others away. */
const placed = (place: Place | null) => ({
  bedId: place && 'bedId' in place ? place.bedId : undefined,
  treeId: place && 'treeId' in place ? place.treeId : undefined,
});

export interface NoteDraft extends PhotoChange {
  date: ISODate;
  text: string;
  place: Place | null;
  /** More places that a new one is written down for as well. */
  also?: readonly Place[];
}

export async function saveNote(
  label: string,
  { date, text, place, also = [], photos, hadPhotos }: NoteDraft,
  before?: Note,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const now = before && (await tx.get('notes', before.id));
    for (const where of before ? [place] : [place, ...also]) {
      // Each has its own copy of the photos, so that one can be deleted without the others.
      const photoIds = await savePhotos(tx, { photos, hadPhotos }, now?.photoIds);
      const fields = { date, text, ...placed(where), photoIds };
      if (before) await tx.update('notes', before.id, fields);
      else await tx.add('notes', fields);
    }
  });
  return historyId;
}

export interface ProblemDraft
  extends PhotoChange,
    Pick<ProblemLog, 'date' | 'title' | 'severity' | 'problemId' | 'plantingId' | 'notes'> {
  place: Place;
  /** More places that a new one is logged for as well, each with the plants that have it there. */
  also?: readonly { place: Place; plantingId?: string | undefined }[];
  isOver?: boolean;
}

export async function saveProblem(
  label: string,
  { place, also = [], photos, hadPhotos, isOver, ...said }: ProblemDraft,
  today: ISODate,
  before?: ProblemLog,
  on: On = { repo },
): Saved {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    const { problemId, plantingId, notes, ...rest } = said;
    const resolvedAt = isOver ? (before?.resolvedAt ?? today) : undefined;
    const first = { place, plantingId };
    const now = before && (await tx.get('problemLogs', before.id));
    for (const where of before ? [first] : [first, ...also]) {
      const photoIds = await savePhotos(tx, { photos, hadPhotos }, now?.photoIds);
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
