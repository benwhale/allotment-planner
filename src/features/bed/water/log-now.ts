import type { SheetAction } from '@/app/extensions';
import { toastUndo } from '@/app/shell';
import { db, readLayout } from '@/db';
import { usualSoak, usualSource, wateringWords } from '@/domain/water';
import { logWatering, readPlotWater } from '@/services/water';
import { latestOn } from './waterings';

/** Two taps this close together are one, made twice by a wet thumb. */
const DOUBLE_TAP_MS = 1000;
let lastTap = { bedId: '', at: 0 };

/**
 * "Watered" in one tap: a good soak, which its toast offers to change. A bed that was watered today
 * already is not soaked again without asking. It opens on what was logged.
 */
export const waterNow: NonNullable<SheetAction['run']> = async ({ target, today, choose }) => {
  const bedId = target.id;
  const at = Date.now();
  if (lastTap.bedId === bedId && at - lastTap.at < DOUBLE_TAP_MS) return;
  lastTap = { bedId, at };

  const [layout, logged] = await Promise.all([
    readLayout(),
    db.wateringEvents.where({ bedId }).toArray(),
  ]);
  const bed = layout?.beds.find((b) => b.id === bedId);
  if (!layout || !bed) return;
  if (latestOn(logged, today)) return choose();

  const { defaults } = layout.plot;
  const { beds, butts, lastButt } = await readPlotWater();
  const size = beds.get(bedId) ?? usualSoak(bed, defaults);
  const sourceButtId = usualSource(lastButt, [size], defaults);
  const { result, historyId } = await logWatering(
    [size],
    { kind: 'soak' },
    { date: today, defaults, sourceButtId },
  );
  const detail = result[0] && wateringWords(result[0], defaults, butts.get(sourceButtId ?? ''));
  toastUndo(`Watered ${bed.name}`, historyId, {
    ...(detail ? { detail } : {}),
    otherAction: { label: 'Change amount', run: choose },
  });
};
