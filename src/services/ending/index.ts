/** Writes down that a crop came to nothing, or was left out before it was started. */
import { type Repo, repo, type Tx } from '@/db';
import { logStage } from '@/domain/schedule';
import type { When } from '@/domain/tasks';
import type { Crop, Failure } from '@/domain/types';

export { type Cause, causesFor, causeWords, whyOf } from './causes';

type On = { repo: Repo };

/** It failed, and its ground is free from that day on. Without a cause, nobody has said why. */
export async function failIn(
  tx: Tx,
  { id, crop }: { id: string; crop: Crop },
  { date, isRough }: When,
  why?: Failure,
): Promise<void> {
  const row = await tx.get('plantings', id);
  if (!row) return;
  const logged = logStage(row, 'clear', date, crop, { isRough });
  await tx.update('plantings', id, { ...logged, failed: true, failedWhy: why });
}

/**
 * Leaves out a crop that was planned and never started. The plan stays on record as one that came to
 * nothing, so it holds no ground, and no draft brings it back.
 */
export async function leaveOutIn(tx: Tx, id: string): Promise<void> {
  if (await tx.get('plantings', id)) {
    await tx.update('plantings', id, { failed: true, failedWhy: undefined });
  }
}

/** One step to undo. */
export async function fail(
  label: string,
  planting: { id: string; crop: Crop },
  when: When,
  why?: Failure,
  on: On = { repo },
): Promise<number | null> {
  const work = (tx: Tx) => failIn(tx, planting, when, why);
  return (await on.repo.transaction(label, work)).historyId;
}

/** Says why a crop failed, for one that nobody had said it of. */
export async function sayWhy(
  label: string,
  id: string,
  why: Failure,
  on: On = { repo },
): Promise<number | null> {
  const work = async (tx: Tx) => {
    if (await tx.get('plantings', id)) await tx.update('plantings', id, { failedWhy: why });
  };
  return (await on.repo.transaction(label, work)).historyId;
}

/** It is growing after all, or is to be grown after all. */
export async function takeBack(
  label: string,
  { id, crop }: { id: string; crop: Crop },
  on: On = { repo },
): Promise<number | null> {
  const work = async (tx: Tx) => {
    const row = await tx.get('plantings', id);
    if (!row) return;
    const back = { failed: undefined, failedWhy: undefined };
    await tx.update('plantings', id, { ...logStage(row, 'clear', null, crop), ...back });
  };
  return (await on.repo.transaction(label, work)).historyId;
}
