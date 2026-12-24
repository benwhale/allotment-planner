/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { type RecordPatch, repo } from '@/db';
import {
  editWindow,
  logStage,
  type MovableStage,
  methodOf,
  nextPlan,
  resetWindow,
  seasonYearOf,
} from '@/domain/schedule';
import type { Bed, Crop, ISODate, Planting, StageKey } from '@/domain/types';
import type { Grown } from './model/grown';
import type { Proposal, Sowing } from './model/propose';
import { shifted, stepsOf } from './model/steps';

type Saved = Promise<number | null>;

/** What the plants are called, where the library does not say it all. */
export interface VarietyChoice {
  id?: string | undefined;
  /** Always set with an id as well, in case the library loses the variety. */
  name?: string | undefined;
}

/** Adds what was proposed. Repeat sowings become one linked planting each. */
export async function savePlantings(
  proposal: Proposal,
  bed: Pick<Bed, 'id' | 'plotId'>,
  variety: VarietyChoice,
  label: string,
): Saved {
  const { crop, wish, sowings } = proposal;
  const base = {
    plotId: bed.plotId,
    bedId: bed.id,
    cropId: crop.id,
    varietyId: variety.id,
    varietyName: variety.name,
    methodId: wish.method.id,
    layout: wish.layout,
  };
  const { historyId } = await repo.transaction(label, async (tx) => {
    let group: string | undefined;
    for (const [i, sowing] of sowings.entries()) {
      const linked = group ? { successionGroupId: group, successionIndex: i } : {};
      const row = await tx.add('plantings', { ...base, ...fieldsOf(sowing), ...linked });
      if (group || sowings.length === 1) continue;
      // The first one lends its id to the group.
      group = row.id;
      await tx.update('plantings', row.id, { successionGroupId: group, successionIndex: 0 });
    }
  });
  return historyId;
}

function fieldsOf({ plan, pinned, actual, region, fit, seasonYear }: Sowing) {
  const isCounted = fit.pattern !== 'scatter';
  return {
    plan,
    actual,
    region,
    seasonYear,
    seed: Math.floor(Math.random() * 2 ** 31),
    ...(pinned.length > 0 && { pinned }),
    ...(isCounted && { plantCount: fit.count, rowDirectionDeg: fit.rowDirectionDeg }),
  };
}

/** Changes plantings from what is stored by now, which may be newer than what is on the screen. */
async function change(
  label: string,
  plantings: readonly Grown[],
  patch: (row: Planting, grown: Grown) => RecordPatch<'plantings'>,
): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const grown of plantings) {
      const row = await tx.get('plantings', grown.row.id);
      if (row) await tx.update('plantings', row.id, patch(row, grown));
    }
  });
  return historyId;
}

/** Says that a stage has happened, or with null that it has not. */
export const markStage = (
  grown: Grown,
  stage: StageKey,
  date: ISODate | null,
  label: string,
): Saved => change(label, [grown], (row) => logStage(row, stage, date, grown.crop));

/** Moves a stage that is still to come by a number of days, for one sowing or for several. */
export const moveStage = (
  plantings: readonly Grown[],
  stage: MovableStage,
  days: number,
  label: string,
): Saved =>
  change(label, plantings, (row, grown) => {
    const { ctx } = grown;
    // From the dates on the screen. What nobody has planned yet can be done from today on.
    const { window = { from: ctx.today, to: ctx.today } } =
      stepsOf(grown, ctx.today).find((step) => step.stage === stage) ?? {};
    return dated(ctx.crop, editWindow(row, stage, shifted(window, days), ctx));
  });

/** Lets a stage follow from the others again. */
export const resetStage = (grown: Grown, stage: MovableStage, label: string): Saved =>
  change(label, [grown], (row) => dated(grown.crop, resetWindow(row, stage, grown.ctx)));

/** Plans a crop that was never started again, for the next time that it can be. */
export const planAgain = (grown: Grown, label: string): Saved =>
  change(label, [grown], (row) => {
    const { crop, variety, frost, today } = grown.ctx;
    const choice = { crop, variety, method: methodOf(crop, row.methodId) };
    return dated(crop, { plan: nextPlan(choice, frost, today), pinned: [] });
  });

/** New dates can carry a crop into another harvest year. One that stays keeps its own. */
function dated(
  crop: Crop,
  { plan, pinned }: ReturnType<typeof editWindow>,
): RecordPatch<'plantings'> {
  const seasonYear = crop.perennial ? undefined : seasonYearOf(plan);
  return {
    plan,
    pinned: pinned.length > 0 ? pinned : undefined,
    ...(seasonYear && { seasonYear }),
  };
}

export const setFailed = (grown: Grown, failed: boolean, label: string): Saved =>
  change(label, [grown], () => ({ failed: failed || undefined }));

/** The user has looked at a guess and says that it is right. */
export const confirmPlanting = (grown: Grown, label: string): Saved =>
  change(label, [grown], () => ({ needsConfirm: undefined }));

export const setNotes = (grown: Grown, notes: string, label: string): Saved =>
  change(label, [grown], () => ({ notes: notes.trim() || undefined }));

export const setVariety = (
  plantings: readonly Grown[],
  { id, name }: VarietyChoice,
  label: string,
): Saved => change(label, plantings, () => ({ varietyId: id, varietyName: name }));

export async function removePlantings(plantings: readonly Grown[], label: string): Saved {
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const { row } of plantings) {
      if (await tx.get('plantings', row.id)) await tx.remove('plantings', row.id);
    }
  });
  return historyId;
}
