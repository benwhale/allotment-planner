/** When a suggestion is started, and when there is something to pick. */
import { whenWords } from '../grow-list/words';
import { methodOf, startWords } from '../schedule';
import type { ISODate } from '../types';
import type { BedSuggestion } from './for-bed';

/** 'Sow outdoors now, until mid May, and pick from about early Aug.' */
export function dateWords(
  { crop, methodId, window: days, dated, start }: BedSuggestion,
  today: ISODate,
): string {
  const method = methodOf(crop, methodId);
  const own = { method, window: days, bestUntil: days.to, isOpen: days.from <= today };
  const words = startWords(crop, start ?? own, today);
  return whenWords(crop, { words, method, plan: dated.plan }, today);
}
