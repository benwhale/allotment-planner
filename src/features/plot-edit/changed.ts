/** Whether a bed was really moved or resized, and when, or whether only its drawing was put right. */
import { toastUndo } from '@/app/shell';
import { addDays, yearOf } from '@/domain/dates';
import { monthName } from '@/domain/reasons/format';
import type { Bed, ISODate } from '@/domain/types';
import { change, lostIn } from './edits';
import type { Thing } from './thing';

/** '15 June 2026' */
export const fullDay = (date: ISODate): string =>
  `${Number(date.slice(8))} ${monthName(date)} ${yearOf(date)}`;

/** The days on which the last change can have been: after the one before it, and not to come. */
export function daysFor({ earlier = [] }: Pick<Bed, 'earlier'>, today: ISODate) {
  const before = earlier.at(-2);
  return { min: before && addDays(before.until, 1), max: today };
}

/** The earlier places, with the last change on another day. */
export function changedOn({ earlier = [] }: Pick<Bed, 'earlier'>, until: ISODate) {
  return earlier.map((place, i) => (i === earlier.length - 1 ? { ...place, until } : place));
}

/** With the crops that are from after the change now, and have lost ground to it. */
async function detailOf(historyId: number | null, usual: string): Promise<string> {
  const lost = await lostIn(historyId);
  return lost ? [usual, `${lost.title}.`, lost.detail].filter(Boolean).join(' ') : usual;
}

export async function sayWhen(thing: Thing, until: ISODate): Promise<void> {
  const earlier = changedOn(thing.record as Bed, until);
  const historyId = await change(thing, { earlier }, `Say when ${thing.name} changed`);
  toastUndo(`${thing.name} changed on ${fullDay(until)}`, historyId, {
    detail: await detailOf(historyId, 'Days before that show it as it was.'),
  });
}

/** Then it was never as it was drawn before, in no year. */
export async function sayPutRight(thing: Thing): Promise<void> {
  const left = (thing.record as Bed).earlier?.slice(0, -1) ?? [];
  const patch = { earlier: left.length > 0 ? left : undefined };
  const historyId = await change(thing, patch, `Put the drawing of ${thing.name} right`);
  toastUndo(`Drawing of ${thing.name} put right`, historyId, {
    detail: await detailOf(historyId, 'Earlier years show it as it is now.'),
  });
}
