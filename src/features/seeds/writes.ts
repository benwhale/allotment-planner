/** Everything that the seed box saves. Each call is one step that can be undone. */
import { type Repo, repo, type Tx } from '@/db';
import { type Amount, leftAs, startedFrom, type Used } from '@/domain/seeds';
import type { ISODate, New, SeedPacket, TaskState } from '@/domain/types';
import type { NewPhoto } from '@/services/photos';
import { dropPhotos, type PhotoDraft, savePhotos } from '@/services/photos/drafts';

type On = { repo: Repo };

export interface Saved {
  packetId: string;
  historyId: number | null;
}

/** What the form of a packet says. */
export interface Filled {
  packet: New<SeedPacket>;
  photos?: readonly PhotoDraft[];
  /** The photos that the form opened with. One that has come since is not one that was taken away. */
  hadPhotos?: readonly string[];
}

/** Adds a packet, or changes one. */
export async function savePacket(
  label: string,
  { packet, photos = [], hadPhotos = [] }: Filled,
  before?: SeedPacket,
  on: On = { repo },
): Promise<Saved> {
  const { result, historyId } = await on.repo.transaction(label, async (tx) => {
    const now = (before && (await tx.get('seedPackets', before.id))?.photoIds) ?? [];
    const since = now.filter((id) => !hadPhotos.includes(id));
    const photoIds = [...((await savePhotos(tx, photos, hadPhotos)) ?? []), ...since];
    const fields = { ...packet, photoIds: photoIds.length > 0 ? photoIds : undefined };
    return before ? tx.update('seedPackets', before.id, fields) : tx.add('seedPackets', fields);
  });
  return { packetId: result.id, historyId };
}

/** One change to one packet. */
async function change(label: string, on: On, run: (tx: Tx) => Promise<unknown>) {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    await run(tx);
  });
  return historyId;
}

/** Its photos go with it, and Undo brings back both. */
export const removePacket = (label: string, { id }: SeedPacket, on: On = { repo }) =>
  change(label, on, async (tx) => {
    await dropPhotos(tx, (await tx.get('seedPackets', id))?.photoIds);
    await tx.remove('seedPackets', id);
  });

/** Adds photos to those that a packet has. */
export const addPhotos = (
  label: string,
  { id }: SeedPacket,
  photos: readonly NewPhoto[],
  on: On = { repo },
) =>
  change(label, on, async (tx) => {
    const packet = await tx.get('seedPackets', id);
    if (!packet) return;
    const photoIds = [...(packet.photoIds ?? [])];
    for (const photo of photos) photoIds.push((await tx.add('photos', photo)).id);
    await tx.update('seedPackets', id, { photoIds });
  });

/** Says how much is left in it. */
export const saveAmount = (
  label: string,
  packet: SeedPacket,
  amount: Amount,
  today: ISODate,
  on: On = { repo },
) => change(label, on, (tx) => tx.update('seedPackets', packet.id, leftAs(amount, today, packet)));

/** Says how many are left in one that was counted. */
export const saveCount = (label: string, { id }: SeedPacket, count: number, on: On = { repo }) =>
  change(label, on, (tx) => tx.update('seedPackets', id, { count }));

/**
 * Says how much is left in a packet, by eye or by number, after something was started from it. With
 * that it is known to be from this packet, which the plan does not always say.
 */
export const saveLeft = (
  label: string,
  { packet: from, plantings }: Used,
  left: Amount | number,
  today: ISODate,
  on: On = { repo },
) =>
  change(label, on, async (tx) => {
    const { packet } = from;
    const amount = typeof left === 'number' ? { count: left } : leftAs(left, today, packet);
    await tx.update('seedPackets', packet.id, amount);
    for (const { id } of plantings) {
      const planting = await tx.get('plantings', id);
      const names = planting && startedFrom(from, planting);
      if (names) await tx.update('plantings', id, names);
    }
  });

/** The user has tried it, or looked it over, and it is still fine. */
export const saveTested = (label: string, { id }: SeedPacket, today: ISODate, on: On = { repo }) =>
  change(label, on, (tx) => tx.update('seedPackets', id, { testedOn: today }));

/** Puts away a line of the list, or the card on Today, by its key. */
export const dismiss = (
  label: string,
  taskKey: string,
  taskStates: readonly TaskState[],
  on: On = { repo },
) =>
  change(label, on, async (tx) => {
    const known = taskStates.find((row) => row.taskKey === taskKey);
    const row = known && (await tx.get('taskStates', known.id));
    if (row) await tx.update('taskStates', row.id, { state: 'dismissed', until: undefined });
    else await tx.add('taskStates', { taskKey, state: 'dismissed' });
  });
