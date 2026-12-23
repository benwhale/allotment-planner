import type { Crop, CustomCrop, CustomVariety, Variety } from '../../../domain/types';

export interface Catalogue {
  /** Every crop, by name. Each carries its built-in varieties and then the user's own. */
  readonly crops: readonly Crop[];
  crop(id: string): Crop | undefined;
  variety(cropId: string, varietyId: string | undefined): Variety | undefined;
  /** Whether the user added or changed this crop. */
  isCustom(cropId: string): boolean;
}

const byName = new Intl.Collator('en-GB', { sensitivity: 'base' }).compare;

/** Puts later items over earlier ones with the same id, keeping the order they first appeared in. */
function mergeById<T extends { id: string }>(items: Iterable<T>): Map<string, T> {
  const merged = new Map<string, T>();
  for (const item of items) merged.set(item.id, item);
  return merged;
}

/**
 * One list of crops from the built-in library and the user's additions. A user's crop or variety
 * with the id of a built-in one replaces it, which is how an edited built-in crop is stored.
 */
export function buildCatalogue(
  builtIn: readonly Crop[],
  customCrops: readonly Pick<CustomCrop, 'crop'>[],
  customVarieties: readonly Pick<CustomVariety, 'cropId' | 'variety'>[],
): Catalogue {
  const own = customCrops.map((c) => c.crop);
  const byId = mergeById([...builtIn, ...own]);

  const added = new Map<string, Variety[]>();
  for (const { cropId, variety } of customVarieties) {
    const list = added.get(cropId) ?? [];
    list.push(variety);
    added.set(cropId, list);
  }
  for (const [cropId, varieties] of added) {
    const crop = byId.get(cropId);
    if (!crop) continue; // its crop was deleted
    byId.set(cropId, {
      ...crop,
      varieties: [...mergeById([...crop.varieties, ...varieties]).values()],
    });
  }

  const customIds = new Set(own.map((c) => c.id));
  return {
    crops: [...byId.values()].sort((a, b) => byName(a.name, b.name)),
    crop: (id) => byId.get(id),
    variety: (cropId, varietyId) => byId.get(cropId)?.varieties.find((v) => v.id === varietyId),
    isCustom: (cropId) => customIds.has(cropId),
  };
}

/**
 * The crop as this variety grows it: its own spacing, height and hardiness over the crop's. Harvest
 * timing is not merged, because it also depends on the method (see the harvest rule in types.ts).
 */
export function withVariety(crop: Crop, variety: Variety | undefined): Crop {
  return variety?.overrides ? { ...crop, ...variety.overrides } : crop;
}
