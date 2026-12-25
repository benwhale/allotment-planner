/** Everything the draft saves. Each call is one step that can be undone, and returns its id. */
import { type NewRecord, type RecordPatch, repo } from '@/db';
import { type ItemId, type Placement, type Places, plantingsOf } from '@/domain/suggest';

export type Saved = Promise<number | null>;

type Fields = RecordPatch<'growItems'>;
/** What to change on the grow list. A field that is undefined is taken out. */
export type Changes = ReadonlyMap<ItemId, Fields>;

/** Changes crops on the grow list: their places, and what was asked of them. */
export async function changeItems(changes: Changes, label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const [id, fields] of changes) {
      if (await tx.get('growItems', id)) await tx.update('growItems', id, fields);
    }
  });
  return historyId;
}

/** Puts crops on the grow list. */
export async function listCrops(items: readonly NewRecord<'growItems'>[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const item of items) await tx.add('growItems', item);
  });
  return historyId;
}

export async function unlistCrops(ids: readonly ItemId[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const id of ids) if (await tx.get('growItems', id)) await tx.remove('growItems', id);
  });
  return historyId;
}

/** The places of a proposal as changes, with others on top of them. */
export function changesFor(places: Places, others: Changes = new Map()): Changes {
  const changes = new Map<ItemId, Fields>(others);
  for (const [id, place] of places) {
    changes.set(id, { ...others.get(id), place: place ?? undefined });
  }
  return changes;
}

/** Turns crops of the draft into plans, one for each sowing. They leave the draft by that. */
export async function plantDraft(placements: readonly Placement[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const placement of placements) {
      const { item } = placement;
      // Once it is used it has no place in the draft, so a second press finds nothing to do.
      if (!(await tx.get('growItems', item.id))?.place) continue;
      const sowings = plantingsOf(placement);
      let group: string | undefined;
      for (const [i, sowing] of sowings.entries()) {
        const linked = group ? { successionGroupId: group, successionIndex: i } : {};
        const seed = Math.floor(Math.random() * 2 ** 31);
        const row = await tx.add('plantings', { ...sowing, ...linked, seed });
        if (i > 0 || sowings.length === 1) continue;
        // The first one lends its id to the group.
        group = row.id;
        await tx.update('plantings', row.id, { successionGroupId: group, successionIndex: 0 });
      }
      await tx.update('growItems', item.id, { place: undefined });
    }
  });
  return historyId;
}
