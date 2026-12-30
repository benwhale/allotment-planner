/** Everything the draft saves. Each call is one step that can be undone, and returns its id. */
import { type NewRecord, type RecordPatch, repo } from '@/db';
import {
  type HelperIdea,
  type ItemId,
  type Placement,
  type Places,
  plantingsOf,
  type Reopened,
} from '@/domain/suggest';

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

/** Puts crops on the grow list, and changes others for them in the same step. */
export async function listCrops(
  items: readonly NewRecord<'growItems'>[],
  label: string,
  changes: Changes = new Map(),
): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const [id, fields] of changes) {
      if (await tx.get('growItems', id)) await tx.update('growItems', id, fields);
    }
    for (const item of items) await tx.add('growItems', item);
  });
  return historyId;
}

/** Plans one planting. Nothing is saved when the crop that it is to grow among has gone by then. */
export async function plantHelper(
  planting: NonNullable<HelperIdea['planting']>,
  label: string,
): Saved {
  const { result, historyId } = await repo.transaction(label, async (tx) => {
    if (!(await tx.get('plantings', planting.hostId))) return false;
    await tx.add('plantings', { ...planting, seed: Math.floor(Math.random() * 2 ** 31) });
    return true;
  });
  return result ? historyId : null;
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

/** Takes plans that nobody has started out of the beds, and has their crops in the draft instead. */
export async function reopenPlans(plans: readonly Reopened[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    // Somebody may have sown one in the meantime. That stays, with what it grows among.
    const staying = new Set<string>();
    for (const { plantings } of plans) {
      const rows = await Promise.all(plantings.map(({ id }) => tx.get('plantings', id)));
      if (!rows.some((row) => !row || Object.keys(row.actual).length > 0)) continue;
      for (const { id, hostId } of plantings) {
        staying.add(id);
        if (hostId) staying.add(hostId);
      }
    }
    for (const { item, plantings, place, asked } of plans) {
      if (plantings.some(({ id }) => staying.has(id))) continue;
      for (const { id } of plantings) await tx.remove('plantings', id);
      if (await tx.get('growItems', item.id)) {
        await tx.update('growItems', item.id, { ...asked, place });
      }
    }
  });
  return historyId;
}

/** Turns crops of the draft into plans, one for each sowing. They leave the draft by that. */
export async function plantDraft(placements: readonly Placement[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    /** What the first of each crop became, for those that grow among it. */
    const rows = new Map<ItemId, string>();
    const hostOf = async ({ among }: Placement): Promise<string | undefined> => {
      if (among?.itemId) return rows.get(among.itemId);
      const host = among?.plantingId && (await tx.get('plantings', among.plantingId));
      return host ? (host.hostId ?? host.id) : undefined;
    };
    // A main crop goes first, so that there is something to be among.
    const inOrder = placements.toSorted(
      (a, b) => Number(Boolean(a.among?.itemId)) - Number(Boolean(b.among?.itemId)),
    );
    for (const placement of inOrder) {
      const { item } = placement;
      // Once it is used it has no place in the draft, so a second press finds nothing to do.
      if (!(await tx.get('growItems', item.id))?.place) continue;
      const sowings = plantingsOf(placement);
      const hostId = await hostOf(placement);
      let group: string | undefined;
      for (const [i, sowing] of sowings.entries()) {
        const linked = group ? { successionGroupId: group, successionIndex: i } : {};
        const seed = Math.floor(Math.random() * 2 ** 31);
        const row = await tx.add('plantings', {
          ...{ ...sowing, ...linked, seed },
          ...(hostId && { hostId }),
        });
        if (i === 0) rows.set(item.id, row.id);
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
