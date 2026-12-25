/** Months that come round every year, by number, as people say them. */
import { MONTH_NAMES } from './format';

const after = (month: number) => (month % 12) + 1;
const before = (month: number) => ((month + 10) % 12) + 1;

/** From the first month of a run to its last, which can be in the next year. */
export type Spell = readonly [first: number, last: number];

/** Months that follow one another, as spells: 11, 12, 1 and 5 are November to January, and May. */
export function spellsOf(months: readonly number[]): Spell[] {
  const chosen = new Set(months);
  if (chosen.size === 12) return [[1, 12]];
  const starts = [...chosen].filter((m) => !chosen.has(before(m))).sort((a, b) => a - b);
  return starts.map((first) => {
    let last = first;
    while (chosen.has(after(last))) last = after(last);
    return [first, last];
  });
}

const nameOf = (month: number) => MONTH_NAMES[month - 1] ?? '';

/** 'May', 'March to April', 'all year' */
export function spellWords([first, last]: Spell): string {
  if (after(last) === first) return 'all year';
  return first === last ? nameOf(first) : `${nameOf(first)} to ${nameOf(last)}`;
}

/** 'in May', 'from March to April', 'all year' */
export function inMonths(spell: Spell): string {
  const words = spellWords(spell);
  if (words === 'all year') return words;
  return spell[0] === spell[1] ? `in ${words}` : `from ${words}`;
}

/** 'June to September', 'March, and August to September', 'all year' */
export const monthWords = (months: readonly number[]): string =>
  spellsOf(months).map(spellWords).join(', and ');
