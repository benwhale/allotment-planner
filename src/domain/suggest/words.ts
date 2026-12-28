/** When a suggestion is started, and when there is something to pick. */
import { whenWords } from '../grow-list/words';
import { methodOf, startWords } from '../schedule';
import type { ISODate } from '../types';
import type { BedSuggestion } from './for-bed';

/** 'Sow outdoors now, until mid May, and pick from about early Aug.' */
export function dateWords(
  { crop, methodId, window, dated }: BedSuggestion,
  today: ISODate,
): string {
  const method = methodOf(crop, methodId);
  const start = { method, window, bestUntil: window.to, isOpen: window.from <= today };
  const words = startWords(crop, start, today);
  return whenWords(crop, { words, method, plan: dated.plan }, today);
}
