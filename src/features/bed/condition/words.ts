import { isFresh } from '@/domain/condition';
import { aboutWords } from '@/domain/forecast';
import { amendmentName } from '@/domain/reasons';
import type { Amendment, ISODate } from '@/domain/types';
import { dayWords } from '../day-words';
import { coverNames, mulchNames } from './kinds';

const upperFirst = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** 'Manured on Sat 2 May', or 'Manured about early May' when nobody knew it better. */
export const entryTitle = ({ kind, date, about }: Amendment, today: ISODate): string =>
  `${amendmentName(kind)} ${about ? `about ${aboutWords(date, today)}` : dayWords(date, today)}`;

/** What it was and how much: 'Horse manure, well rotted, 3 barrows'. Empty when nobody said. */
export function entryDetail(entry: Amendment): string {
  const { kind, cover, mulch, material, amount, ph, notes } = entry;
  const says = (word: RegExp) => word.test(material ?? '');
  const fresh = kind === 'manure' ? isFresh(entry) : undefined;
  const words = [
    ph === undefined ? '' : `pH ${ph.toFixed(1)}`,
    cover ? coverNames[cover] : '',
    mulch ? mulchNames[mulch] : '',
    material,
    // Unless the material says so itself: 'Well-rotted horse manure'.
    fresh === true && !says(/fresh/i) ? 'fresh' : '',
    fresh === false && !says(/rotted/i) ? 'well rotted' : '',
    amount,
    notes,
  ]
    .filter(Boolean)
    .join(', ');
  return words.startsWith('pH') ? words : upperFirst(words);
}
