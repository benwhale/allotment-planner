/** Everything that the seed box saves. Each call is one step that can be undone. */
import { type Repo, repo, type Tx } from '@/db';
import type { ISODate, New, SeedPacket, TaskState } from '@/domain/types';
import { leftAs } from './model/draft';
import type { Amount } from './model/words';

type On = { repo: Repo };

export interface Saved {
  packetId: string;
  historyId: number | null;
}

/** Adds a packet, or changes one. */
export async function savePacket(
  label: string,
  packet: New<SeedPacket>,
  packetId?: string,
  on: On = { repo },
): Promise<Saved> {
  const { result, historyId } = await on.repo.transaction(label, (tx) =>
    packetId ? tx.update('seedPackets', packetId, packet) : tx.add('seedPackets', packet),
  );
  return { packetId: result.id, historyId };
}

/** One change to one packet. */
async function change(label: string, on: On, run: (tx: Tx) => Promise<unknown>) {
  const { historyId } = await on.repo.transaction(label, async (tx) => {
    await run(tx);
  });
  return historyId;
}

export const removePacket = (label: string, { id }: SeedPacket, on: On = { repo }) =>
  change(label, on, (tx) => tx.remove('seedPackets', id));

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
