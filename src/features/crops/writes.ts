/** Everything the crop screens save. Each call is one step that can be undone, and returns its id. */
import { repo } from '@/db';
import type { Crop, CustomCrop, CustomVariety, GrowItem, Variety } from '@/domain/types';
import type { Item } from './model/want';

type Saved = Promise<number | null>;

/** Adds a crop of the user's own, or changes one. */
export async function saveCrop(crop: Crop, row: CustomCrop | null): Saved {
  const { historyId } = await repo.transaction(crop.name, async (tx) => {
    if (row) await tx.update('customCrops', row.id, { crop });
    else await tx.add('customCrops', { crop });
  });
  return historyId;
}

/** Takes a crop of the user's own away, with the varieties that were added to it. */
export async function deleteCrop(row: CustomCrop, varieties: readonly CustomVariety[]): Saved {
  const { historyId } = await repo.transaction(`Delete ${row.crop.name}`, async (tx) => {
    for (const variety of varieties) await tx.remove('customVarieties', variety.id);
    await tx.remove('customCrops', row.id);
  });
  return historyId;
}

/** Adds a variety of the user's own to any crop, or changes one. */
export async function saveVariety(
  cropId: string,
  variety: Variety,
  row: CustomVariety | null,
): Saved {
  const { historyId } = await repo.transaction(variety.name, async (tx) => {
    if (row) await tx.update('customVarieties', row.id, { variety });
    else await tx.add('customVarieties', { cropId, variety });
  });
  return historyId;
}

export async function deleteVariety(row: CustomVariety): Saved {
  const { historyId } = await repo.transaction(`Delete ${row.variety.name}`, (tx) =>
    tx.remove('customVarieties', row.id),
  );
  return historyId;
}

// ── The grow list ────────────────────────────────────────────────────────────

export async function listCrop(
  item: Pick<GrowItem, 'plotId' | 'cropId'> & Item,
  label: string,
): Saved {
  const { historyId } = await repo.transaction(label, (tx) => tx.add('growItems', item));
  return historyId;
}

/** Changes what the list knows about a crop. A field that is undefined is taken out. */
export async function changeItem(item: GrowItem, fields: Partial<Item>, label: string): Saved {
  const { historyId } = await repo.transaction(label, (tx) =>
    tx.update('growItems', item.id, fields),
  );
  return historyId;
}

export async function unlistCrops(items: readonly GrowItem[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const { id } of items) await tx.remove('growItems', id);
  });
  return historyId;
}
