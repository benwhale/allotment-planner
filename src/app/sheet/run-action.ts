import type { ISODate } from '../../domain/types';
import type { MapTarget, SheetAction } from '../extensions';

/** Runs an action. If it fails, even before its first await, `useFailureToast` says so. */
export async function runAction(
  action: SheetAction,
  target: MapTarget,
  today: ISODate,
): Promise<void> {
  await action.run?.({ target, today });
}
