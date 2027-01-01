/** Moves what was filed under the wrong crop to the right one, with everything recorded about it. */
import { builtInCatalogue, refiled } from '../data/crops';
import { clearingAfter, endingBy, harvestPlan, isDate, referenceFrost } from '../domain/schedule';
import type { DateWindow, Planting, StageKey } from '../domain/types';
import type { Repo } from './repo';
import type { AllotmentDb } from './schema';

/**
 * The plan with its harvest worked out for the crop that it turned out to be. What the user set stays,
 * moves what comes after it and ends what comes before it. What was never planned is not made up. None of these
 * crops waits for the frost.
 */
function planAs(
  { cropId, varietyId }: { cropId: string; varietyId: string },
  { methodId, plan, pinned, seasonYear }: Planting,
): Planting['plan'] {
  const crop = builtInCatalogue.crop(cropId);
  const method = crop?.methods.find(({ id }) => id === methodId);
  if (!crop || !method) return plan;
  const choice = { crop, variety: builtInCatalogue.variety(cropId, varietyId), method };
  const set = (stage: StageKey) =>
    pinned?.some((pin) => pin.stage === stage && isDate(pin)) ? plan[stage] : undefined;
  const own = set('firstHarvest');
  const { firstHarvest, lastHarvest } = harvestPlan(choice, plan, referenceFrost(seasonYear), own);
  const cleared = set('clear');
  const by = (window: DateWindow | undefined, end: DateWindow | undefined) =>
    window && end ? endingBy(window, end) : window;
  const last = set('lastHarvest') ?? by(lastHarvest, cleared);
  const first = own ?? by(by(firstHarvest, set('lastHarvest')), cleared);
  const clear = cleared ?? (last && clearingAfter(last));
  return {
    ...plan,
    ...(plan.firstHarvest && first && { firstHarvest: first }),
    ...(plan.lastHarvest && last && { lastHarvest: last }),
    ...(plan.clear && clear && { clear }),
  };
}

/**
 * Runs whenever the app opens and after a backup is restored, which can bring the old rows back. Harvests,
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
