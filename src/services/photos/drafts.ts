/** Photos on their way into a record that has `photoIds`: a note, a problem or a seed packet. */
import type { Tx } from '@/db';
import type { NewPhoto } from '.';

/** A photo that is kept already, or one that was just chosen. */
export type PhotoDraft = { id: string } | { key: string; photo: NewPhoto };

/** What a form says about the photos of its record. */
export interface PhotoChange {
  photos: readonly PhotoDraft[];
  /** Those that it opened with. Only these can have been taken away in it. */
  hadPhotos?: readonly string[];
}

/**
 * Keeps the new ones, forgets those that were taken away, and says which there are. `now` is what the
 * record has at this moment: one that has come since the form was opened, such as from another
 * device, was never in the form, so it stays. One that has gone since is not put back.
 */
export async function savePhotos(
  tx: Tx,
  { photos, hadPhotos = [] }: PhotoChange,
  now: readonly string[] = [],
): Promise<string[] | undefined> {
  const ids: string[] = [];
  for (const draft of photos) {
    if ('id' in draft && !now.includes(draft.id)) continue;
    ids.push('id' in draft ? draft.id : (await tx.add('photos', draft.photo)).id);
  }
  await dropPhotos(
    tx,
    hadPhotos.filter((id) => !ids.includes(id)),
  );
  ids.push(...now.filter((id) => !hadPhotos.includes(id) && !ids.includes(id)));
  return ids.length > 0 ? ids : undefined;
}

export async function dropPhotos(tx: Tx, ids: readonly string[] = []): Promise<void> {
  for (const id of ids) if (await tx.get('photos', id)) await tx.remove('photos', id);
}
