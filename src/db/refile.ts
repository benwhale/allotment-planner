/** Moves what was filed under the wrong crop to the right one, with everything recorded about it. */
import { builtInCatalogue, refiled } from '../data/crops';
import { harvestPlan, referenceFrost } from '../domain/schedule';
import type { Planting, StageKey } from '../domain/types';
import type { Repo } from './repo';
import type { AllotmentDb } from './schema';

/** What the crop decides. The user or the time of year decides when it is started. */
const BY_CROP = ['firstHarvest', 'lastHarvest', 'clear'] as const satisfies StageKey[];

/**
 * The plan with its harvest worked out for the crop that it turned out to be. What the user set stays,
 * and what was never planned is not made up. None of these crops waits for the frost.
 */
function planAs(
  { cropId, varietyId }: { cropId: string; varietyId: string },
  { methodId, plan, pinned, seasonYear }: Planting,
): Planting['plan'] {
  const crop = builtInCatalogue.crop(cropId);
  const method = crop?.methods.find(({ id }) => id === methodId);
  if (!crop || !method) return plan;
  const choice = { crop, variety: builtInCatalogue.variety(cropId, varietyId), method };
  const isSet = (stage: StageKey) => pinned?.some((pin) => pin.stage === stage);
  const harvest = harvestPlan(choice, plan, referenceFrost(seasonYear));
  const now = { ...plan };
  for (const stage of BY_CROP) {
    if (now[stage] && harvest[stage] && !isSet(stage)) now[stage] = harvest[stage];
  }
  return now;
}

/**
 * Runs whenever the app opens, because a backup from before can bring the old rows back. Harvests,
 * observations and notes name the planting and not the crop, so they come along by themselves.
 */
export async function refileVarieties(db: AllotmentDb, repo: Repo): Promise<void> {
  await repo.transaction(
    'Varieties under their own crop',
    async (tx) => {
      const isLive = (row: { deletedAt: number | null }) => row.deletedAt === null;
      // The user's own entry for the variety moves too, so that what they wrote about it stays.
      const own = new Set<string>();
      for (const { id, cropId, variety } of await db.customVarieties.filter(isLive).toArray()) {
        const to = refiled({ cropId, varietyName: variety.name });
        if (!to) continue;
        own.add(variety.id);
        await tx.update('customVarieties', id, { cropId: to.cropId });
      }
      const placeOf = (row: Parameters<typeof refiled>[0]) => {
        const to = refiled(row);
        return to && row.varietyId && own.has(row.varietyId)
          ? { ...to, varietyId: row.varietyId }
          : to;
      };
      for (const row of await db.plantings.filter(isLive).toArray()) {
        const to = placeOf(row);
        if (!to) continue;
        await tx.update('plantings', row.id, { ...to, plan: planAs(refiled(row) ?? to, row) });
      }
      for (const row of await db.growItems.filter(isLive).toArray()) {
        const to = placeOf(row);
        if (to) await tx.update('growItems', row.id, to);
      }
      for (const row of await db.seedPackets.filter(isLive).toArray()) {
        const to = placeOf(row);
        if (to) await tx.update('seedPackets', row.id, to);
      }
    },
    { undoable: false },
  );
}
