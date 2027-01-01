/** Photos on their way into a record that has `photoIds`: a note, a problem or a seed packet. */
import type { Tx } from '@/db';
import type { NewPhoto } from '.';

/** A photo that is kept already, or one that was just chosen. */
export type PhotoDraft = { id: string } | { key: string; photo: NewPhoto };

/** Keeps the new ones, forgets those that were taken away, and says which there are now. */
export async function savePhotos(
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

export async function dropPhotos(tx: Tx, ids: readonly string[] = []): Promise<void> {
  for (const id of ids) if (await tx.get('photos', id)) await tx.remove('photos', id);
}
