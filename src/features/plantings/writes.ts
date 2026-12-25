/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { type RecordPatch, repo, type Tx } from '@/db';
import { isSameVariety } from '@/domain/grow-list';
import {
  editWindow,
  logStage,
  type MovableStage,
  methodOf,
  nextPlan,
  resetWindow,
  seasonYearOf,
} from '@/domain/schedule';
import { packetAfter, wayWith } from '@/domain/seeds';
import type { Bed, Crop, GrowItem, ISODate, Planting, StageKey } from '@/domain/types';
import type { Grown } from './model/grown';
import { type Asked, listedFor, seasonChange, type VarietyChoice, wishOf } from './model/known';
import type { Proposal, Sowing } from './model/propose';
import { shifted, stepsOf } from './model/steps';

export type Saved = Promise<number | null>;

/** A mode with an Undo of its own keeps its steps apart from all others. */
export interface Steps {
  scope?: string;
}

/** What to save, and which variety of the crop that is. */
export interface Chosen {
  proposal: Proposal;
  bed: Pick<Bed, 'id' | 'plotId'>;
  variety: VarietyChoice;
  /** What the user set for it on the form. */
  asked: Asked;
}

/**
 * Adds what was proposed, for a crop on the grow list if it was there. Repeat sowings become one
 * linked planting each.
 */
export async function savePlantings(
  chosen: Chosen,
  growItemId: string | undefined,
  label: string,
  steps: Steps = {},
): Saved {
  const { sowings } = chosen.proposal;
  const work = async (tx: Tx) => {
    let group: string | undefined;
    for (const [i, sowing] of sowings.entries()) {
      const linked = group ? { successionGroupId: group, successionIndex: i } : {};
      const row = await tx.add('plantings', { ...rowFor(sowing, chosen), growItemId, ...linked });
      if (group || sowings.length === 1) continue;
      // The first one lends its id to the group.
      group = row.id;
      await tx.update('plantings', row.id, { successionGroupId: group, successionIndex: 0 });
    }
    await noteWish(tx, growItemId, chosen);
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

/**
 * Gives a planting that is only planned, with its repeat sowings, another time, place or number.
 * What else is known about each stays, such as its notes, and its variety unless the user chose
 * another one for all of them.
 */
export async function replan(
  plantings: readonly Grown[],
  chosen: Chosen,
  label: string,
  steps: Steps = {},
): Saved {
  const { sowings, crop, wish } = chosen.proposal;
  const isRenamed = 'varietyId' in chosen.asked;
  const [first] = plantings;
  if (!first) return null;
  const { id, growItemId, successionGroupId, successionIndex = 0 } = first.row;
  const group = successionGroupId ?? (sowings.length > 1 ? id : undefined);
  const work = async (tx: Tx) => {
    for (const [i, sowing] of sowings.entries()) {
      const fields = {
        ...rowFor(sowing, chosen),
        ...(group && { successionGroupId: group, successionIndex: successionIndex + i }),
      };
      const row = plantings[i] && (await tx.get('plantings', plantings[i].row.id));
      if (!row) {
        await tx.add('plantings', { ...fields, growItemId });
        continue;
      }
      // It keeps its look, and it is not next to what it shared the ground with in another bed.
      const { seed, varietyId, varietyName } = row;
      const seedPacketId = packetAfter(crop, row, wish.method.id);
      const hostId = row.bedId === fields.bedId ? row.hostId : undefined;
      await tx.update('plantings', row.id, {
        ...fields,
        ...(!isRenamed && { varietyId, varietyName, seedPacketId }),
        seed,
        hostId,
        needsConfirm: undefined,
      });
    }
    await removeAll(tx, plantings.slice(sowings.length));
    await noteWish(tx, growItemId, chosen);
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

/**
 * Writes what was asked for on the form to the crop on the grow list as well. So the list still
 * says what is wanted when the plan is taken out of its bed, or when the bed goes.
 */
async function noteWish(
  tx: Tx,
  growItemId: string | undefined,
  { proposal: { crop, wish, sowings }, asked }: Chosen,
): Promise<void> {
  const [first] = sowings;
  // What is growing already says nothing about what is still wanted.
  if (!growItemId || !first || wish.started) return;
  const item = await tx.get('growItems', growItemId);
  if (!item) return;
  const planned = { ...first, methodId: wish.method.id };
  await tx.update('growItems', growItemId, {
    ...seasonChange(item, crop, planned),
    seedPacketId: packetAfter(crop, item, wish.method.id),
    ...asked,
  });
}

/** Every field that a proposal decides, also those that it leaves empty. */
function rowFor(
  { plan, pinned, actual, region, fit, seasonYear }: Sowing,
  { proposal: { crop, wish }, bed, variety }: Chosen,
) {
  const isCounted = fit.pattern !== 'scatter';
  return {
    plotId: bed.plotId,
    bedId: bed.id,
    cropId: crop.id,
    varietyId: variety.id,
    varietyName: variety.name,
    seedPacketId: variety.packetId ?? undefined,
    methodId: wish.method.id,
    layout: wish.layout,
    plan,
    pinned: pinned.length > 0 ? pinned : undefined,
    actual,
    region,
    seasonYear,
    seed: Math.floor(Math.random() * 2 ** 31),
    plantCount: isCounted ? fit.count : undefined,
    rowDirectionDeg: isCounted ? fit.rowDirectionDeg : undefined,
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

/**
 * Plans a crop that was never started again, for the next time that it can be. If it is on the grow
 * list of that season already, it is the one for that.
 */
export const planAgain = (
  grown: Grown,
  { items, plantings }: { items: readonly GrowItem[]; plantings: readonly Grown[] },
  label: string,
): Saved =>
  change(label, [grown], (row) => {
    const { crop, variety, frost, today } = grown.ctx;
    const choice = { crop, variety, method: methodOf(crop, row.methodId) };
    const again = dated(crop, { plan: nextPlan(choice, frost, today), pinned: [] });
    const rows = plantings.map((other) => other.row);
    const item = listedFor(crop, { ...row, ...again }, items, rows, today);
    return { ...again, ...(item && { growItemId: item.id }) };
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

/**
 * Says which variety the first of these sowings is, and from which packet. The others follow it, but
 * keep a packet of their own that is of the same variety if they were sown from it, or if the choice
 * was not about the packet. With the id of the crop on the grow list that they are for, it is noted
 * there as well.
 */
export async function setVariety(
  plantings: readonly Grown[],
  { id, name, packetId }: VarietyChoice,
  label: string,
  growItemId?: string,
): Saved {
  const names = { varietyId: id, varietyName: name };
  const seedPacketId = packetId ?? undefined;
  const all = { ...names, seedPacketId };
  const { historyId } = await repo.transaction(label, async (tx) => {
    const [first, ...others] = plantings;
    const row = first && (await tx.get('plantings', first.row.id));
    const isSamePacket = row?.seedPacketId === seedPacketId;
    const namesFor = (other: Planting | GrowItem, isSown: boolean) =>
      other.seedPacketId && isSameVariety(other, names) && (isSown || isSamePacket) ? names : all;
    if (row) await tx.update('plantings', row.id, all);
    for (const { row, status } of others) {
      const other = await tx.get('plantings', row.id);
      if (other) await tx.update('plantings', other.id, namesFor(other, status !== 'planned'));
    }
    const listed = growItemId && (await tx.get('growItems', growItemId));
    if (listed) await tx.update('growItems', listed.id, namesFor(listed, false));
  });
  return historyId;
}

/** Takes plantings away, and with an item also the crop on the grow list that they were for. */
export async function removePlantings(
  plantings: readonly Grown[],
  label: string,
  item?: GrowItem,
  steps: Steps = {},
): Saved {
  const work = async (tx: Tx) => {
    await removeAll(tx, plantings);
    if (item && (await tx.get('growItems', item.id))) await tx.remove('growItems', item.id);
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

async function removeAll(tx: Tx, plantings: readonly Grown[]): Promise<void> {
  for (const { row } of plantings) {
    if (await tx.get('plantings', row.id)) await tx.remove('plantings', row.id);
  }
}

/**
 * Takes a plan out of its bed, with its repeat sowings. The crop is on the grow list again, or for
 * the first time when it was planned straight into the bed.
 */
export async function takeOut(
  plantings: readonly Grown[],
  item: GrowItem | undefined,
  bed: Pick<Bed, 'shape'>,
  label: string,
  steps: Steps = {},
): Saved {
  const [first] = plantings;
  if (!first) return null;
  const { row, crop, ctx } = first;
  const work = async (tx: Tx) => {
    await removeAll(tx, plantings);
    const listed = item && (await tx.get('growItems', item.id));
    if (!listed) {
      const wish = wishOf(plantings, bed, ctx);
      await tx.add('growItems', { plotId: row.plotId, cropId: crop.id, ...wish });
      return;
    }
    // It says what was asked for already. But the plan can have been missed and made again since,
    // and nobody has told the list of a variety that was noted for a single sowing, or for one that
    // was said to be growing already.
    const { varietyId, varietyName, seedPacketId } = row;
    const isNamed =
      (varietyName ?? varietyId) !== undefined && plantings.every((p) => isSameVariety(p.row, row));
    const isFromOne = plantings.every((p) => p.row.seedPacketId === seedPacketId);
    await tx.update('growItems', listed.id, {
      ...seasonChange(listed, crop, row),
      ...(isNamed && { varietyId, varietyName }),
      ...((isNamed || seedPacketId) && isFromOne && { seedPacketId, ...wayWith(crop, row) }),
    });
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

// ── The grow list ────────────────────────────────────────────────────────────

/** Puts a crop on the grow list of a season. Where it goes can wait. */
export async function listCrop(
  crop: Pick<GrowItem, 'plotId' | 'cropId' | 'seasonYear' | 'varietyId' | 'varietyName'>,
  label: string,
  steps: Steps = {},
): Saved {
  return (await repo.transaction(label, (tx) => tx.add('growItems', crop), steps)).historyId;
}

/** Takes a crop that has no bed off the list again. */
export async function unlistCrop({ id }: GrowItem, label: string, steps: Steps = {}): Saved {
  const work = async (tx: Tx) => {
    if (await tx.get('growItems', id)) await tx.remove('growItems', id);
  };
  return (await repo.transaction(label, work, steps)).historyId;
}
