/** Whether a bed was really moved or resized, and when, or whether only its drawing was put right. */
import { toastUndo } from '@/app/shell';
import { addDays } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { Bed, ISODate } from '@/domain/types';
import { change } from './edits';
import type { Thing } from './thing';

/** The days on which the last change can have been: after the one before it, and not to come. */
export function daysFor({ earlier = [] }: Pick<Bed, 'earlier'>, today: ISODate) {
  const before = earlier.at(-2);
  return { min: before && addDays(before.until, 1), max: today };
}

/** The earlier places, with the last change on another day. */
export function changedOn({ earlier = [] }: Pick<Bed, 'earlier'>, until: ISODate) {
  return earlier.map((place, i) => (i === earlier.length - 1 ? { ...place, until } : place));
}

export async function sayWhen(thing: Thing, until: ISODate): Promise<void> {
  const earlier = changedOn(thing.record as Bed, until);
  const historyId = await change(thing, { earlier }, `Say when ${thing.name} changed`);
  toastUndo(`${thing.name} changed on ${formatDay(until)}`, historyId, {
    detail: 'Days before that show it as it was.',
  });
}

/** Then it was never as it was drawn before, in no year. */
export async function sayPutRight(thing: Thing): Promise<void> {
  const left = (thing.record as Bed).earlier?.slice(0, -1) ?? [];
  const patch = { earlier: left.length > 0 ? left : undefined };
  const historyId = await change(thing, patch, `Put the drawing of ${thing.name} right`);
  toastUndo(`Drawing of ${thing.name} put right`, historyId, {
    detail: 'Earlier years show it as it is now.',
  });
}
