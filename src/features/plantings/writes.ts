/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { type RecordPatch, repo, type Tx } from '@/db';
import { isSameVariety } from '@/domain/grow-list';
import { setOut } from '@/domain/grow-list/plots';
import {
  editWindow,
  logStage,
  type MovableStage,
  resetWindow,
  seasonYearOf,
} from '@/domain/schedule';
import { packetAfter, wayWith } from '@/domain/seeds';
import { hostIdOf } from '@/domain/sharing';
import type { Bed, Crop, GrowItem, ISODate, Planting, StageKey } from '@/domain/types';
import type { Grown } from './model/grown';
import type { Follower } from './model/guests';
import { type Asked, listedFor, seasonChange, type VarietyChoice, wishOf } from './model/known';
import type { Leaving, NextTime } from './model/plan';
import type { Proposal, Sowing } from './model/propose';
import type { Reshaped } from './model/reshape';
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
  /** The crop on the grow list that it is for. */
  growItemId?: string | undefined;
}

/** Adds what was proposed, and what is to grow among it: more crops, and what is there already. */
export async function savePlantings(
  chosen: Chosen,
  label: string,
  {
    guests = [],
    followers = [],
    ...steps
  }: Steps & { guests?: readonly Chosen[]; followers?: readonly Follower[] } = {},
): Saved {
  const work = async (tx: Tx) => {
    const hostId = await add(tx, chosen);
    for (const guest of guests) await add(tx, guest, hostId);
    for (const { grown, fields } of followers) {
      await redate(tx, grown, () => ({ ...fields, hostId }));
    }
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

/** Adds crops among others that are there already, or are planned there. */
export async function saveGuests(guests: readonly Chosen[], label: string): Saved {
  const work = async (tx: Tx) => {
    for (const guest of guests) await add(tx, guest);
  };
  return (await repo.transaction(label, work)).historyId;
}

/** Repeat sowings become one linked planting each. Returns the id of the first. */
async function add(tx: Tx, chosen: Chosen, hostId?: string): Promise<string | undefined> {
  const { proposal, growItemId } = chosen;
  const { sowings } = proposal;
  const among = hostId ? { hostId } : {};
  let group: string | undefined;
  for (const [i, sowing] of sowings.entries()) {
    const linked = group ? { successionGroupId: group, successionIndex: i } : {};
    const fields = { ...rowFor(sowing, chosen), growItemId, ...linked, ...among };
    const row = await tx.add('plantings', fields);
    if (group) continue;
    // The first one lends its id to the group.
    group = row.id;
    if (sowings.length === 1) continue;
    await tx.update('plantings', row.id, { successionGroupId: group, successionIndex: 0 });
  }
  await noteWish(tx, growItemId, chosen);
  return group;
}

/**
 * Gives a planting that is only planned, with its repeat sowings, another time, place or number.
 * What else is known about each stays, such as its notes, and its variety unless the user chose
 * another one for all of them. The plans among it go along, and what is there already is taken in.
 */
export async function replan(
  plantings: readonly Grown[],
  chosen: Chosen,
  label: string,
  { followers = [], ...steps }: Steps & { followers?: readonly Follower[] } = {},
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
      // It keeps its look.
      const { seed, varietyId, varietyName } = row;
      const seedPacketId = packetAfter(crop, row, wish.method.id);
      await tx.update('plantings', row.id, {
        ...fields,
        ...(!isRenamed && { varietyId, varietyName, seedPacketId }),
        seed,
        needsConfirm: undefined,
      });
    }
    for (const { grown, fields } of followers) await redate(tx, grown, () => fields);
    await removeAll(tx, plantings.slice(sowings.length));
    await noteWish(tx, growItemId, chosen);
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

/**
 * Changes a planting because of another one. Nobody has asked for anything new here, so all that can
 * change on the grow list is the season.
 */
async function redate(
  tx: Tx,
  { row: { id }, crop }: Grown,
  fieldsOf: (row: Planting) => RecordPatch<'plantings'>,
): Promise<void> {
  const row = await tx.get('plantings', id);
  if (!row) return;
  const fields = fieldsOf(row);
  await tx.update('plantings', id, fields);
  const planned = { ...row, ...fields };
  const item = planned.growItemId ? await tx.get('growItems', planned.growItemId) : undefined;
  if (!item) return;
  const { seasonYear, ...rest } = seasonChange(item, crop, planned);
  if (seasonYear) await tx.update('growItems', item.id, { seasonYear, ...rest });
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
  return {
    plotId: bed.plotId,
    bedId: bed.id,
    hostId: wish.among && hostIdOf(wish.among),
    cropId: crop.id,
    varietyId: variety.id,
    varietyName: variety.name,
    seedPacketId: variety.packetId ?? undefined,
    methodId: wish.method.id,
    layout: wish.layout,
    support: wish.support,
    plan,
    pinned: pinned.length > 0 ? pinned : undefined,
    actual,
    region,
    seasonYear,
    seed: Math.floor(Math.random() * 2 ** 31),
    ...setOut(fit),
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
 * Plans a crop that was never started again, for the next time that it can be, and what is to grow
 * among it. What is on the grow list of that season already is for that.
 */
export async function planAgain(
  { dates, followers }: NextTime,
  grown: Grown,
  { items, plantings }: { items: readonly GrowItem[]; plantings: readonly Grown[] },
  label: string,
): Saved {
  const rows = plantings.map((other) => other.row);
  const all = [{ grown, fields: dated(grown.crop, dates) }, ...followers];
  const { historyId } = await repo.transaction(label, async (tx) => {
    for (const { grown: planned, fields } of all) {
      const { crop, ctx } = planned;
      await redate(tx, planned, (row) => {
        const item = listedFor(crop, { ...row, ...fields }, items, rows, ctx.today);
        return { ...fields, ...(item && { growItemId: item.id }) };
      });
    }
  });
  return historyId;
}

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

/** It failed, and its ground is free from that day on. Null when it is growing after all. */
export const setFailed = (grown: Grown, on: ISODate | null, label: string): Saved =>
  change(label, [grown], (row) => ({
    ...logStage(row, 'clear', on, grown.crop),
    failed: on ? true : undefined,
  }));

/** The user has looked at a guess and says that it is right. */
export const confirmPlanting = (grown: Grown, label: string): Saved =>
  change(label, [grown], () => ({ needsConfirm: undefined }));

/** What holds it up from now on. Undefined for the usual one for the crop. */
export const setSupport = (grown: Grown, support: Planting['support'], label: string): Saved =>
  change(label, [grown], () => ({ support }));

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

/** With what is to grow among a plan, when that leaves together with it. */
type Together = Steps & { along?: readonly Leaving[] };

/** Takes plantings away, and with an item also the crop on the grow list that they were for. */
export async function removePlantings(
  plantings: readonly Grown[],
  label: string,
  item?: GrowItem,
  { along = [], ...steps }: Together = {},
): Saved {
  const work = async (tx: Tx) => {
    for (const { plantings: some, wanted } of [{ plantings, wanted: item }, ...along]) {
      await removeAll(tx, some);
      if (wanted && (await tx.get('growItems', wanted.id))) {
        await tx.remove('growItems', wanted.id);
      }
    }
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
  { along = [], ...steps }: Together = {},
): Saved {
  if (plantings.length === 0) return null;
  const work = async (tx: Tx) => {
    await backOnList(tx, plantings, item, bed);
    for (const { plantings: some, wanted, isOpen } of along) {
      if (isOpen) await backOnList(tx, some, wanted, bed);
      else await removeAll(tx, some);
    }
  };
  return (await repo.transaction(label, work, steps)).historyId;
}

async function backOnList(
  tx: Tx,
  plantings: readonly Grown[],
  item: GrowItem | undefined,
  bed: Pick<Bed, 'shape'>,
): Promise<void> {
  const [first] = plantings;
  if (!first) return;
  const { row, crop, ctx } = first;
  await removeAll(tx, plantings);
  const listed = item && (await tx.get('growItems', item.id));
  if (!listed) {
    const household = (await tx.get('plots', row.plotId))?.household;
    const wish = wishOf(plantings, bed, { ...ctx, household });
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

/**
 * Gives plantings that share their ground another space. With a second part they are split: that
 * half becomes plantings of its own, with all that is known of the first, and what was logged or
 * picked so far stays with the first. A guess about the dates is still one that the user has to check.
 * They can also go to another bed.
 */
export async function saveSpace(
  [first = [], second = []]: readonly (readonly Reshaped[])[],
  label: string,
  to?: Pick<Bed, 'id' | 'plotId'>,
): Saved {
  const there = to && { bedId: to.id, plotId: to.plotId };
  const work = async (tx: Tx) => {
    const copies = new Map<string, string>();
    // The main crop comes first, so the others can name the copy of it.
    for (const { before, region, rowDirectionDeg, plantCount } of second) {
      const row = await tx.get('plantings', before.row.id);
      if (!row) continue;
      const { id, createdAt, updatedAt, deletedAt, rev, ...known } = row;
      const copy = await tx.add('plantings', {
        ...known,
        region,
        rowDirectionDeg,
        plantCount,
        hostId: known.hostId && (copies.get(known.hostId) ?? known.hostId),
        // It is no sowing of its own that comes some weeks after the others.
        successionGroupId: undefined,
        successionIndex: undefined,
        seed: known.seed + 1,
      });
      copies.set(id, copy.id);
    }
    for (const { before, region, rowDirectionDeg, plantCount } of first) {
      if (await tx.get('plantings', before.row.id)) {
        await tx.update('plantings', before.row.id, {
          ...there,
          region,
          rowDirectionDeg,
          plantCount,
        });
      }
    }
  };
  return (await repo.transaction(label, work)).historyId;
}
