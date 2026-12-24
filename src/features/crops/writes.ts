/** Everything the crop screens save. Each call is one step that can be undone, and returns its id. */
import { repo } from '@/db';
import type { Crop, CustomCrop, CustomVariety, Variety } from '@/domain/types';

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
