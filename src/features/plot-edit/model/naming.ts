/** Names for things that are added, copied or turned into something else. */

/** "Bed 9" is a "Bed" with a 9 after it, and "B1" a "B" with a 1. */
function parted(name: string): { words: string; number: string } {
  const number = /\d*$/.exec(name)?.[0] ?? '';
  return { words: name.slice(0, name.length - number.length), number };
}

const isAlike = (a: string, b: string): boolean =>
  a.trimEnd().toLowerCase() === b.trimEnd().toLowerCase();

/**
 * The next name in a row: "Bed 10" after Bed 9, "B4" after B3, and "Shed 2" after Shed. The name
 * itself when nothing is called that yet, with or without a number.
 */
export function nextName(name: string, taken: readonly string[]): string {
  const { words, number } = parted(name);
  const numbers = taken
    .map(parted)
    .filter((other) => isAlike(other.words, words))
    .map((other) => Number(other.number || 1));
  if (numbers.length === 0) return name;
  return `${number ? words : `${name} `}${Math.max(...numbers) + 1}`;
}

const escaped = (word: string): string => word.replace(/[$()*+./?[\\\]^{|}-]/g, '\\$&');

/**
 * What it is called once it is something else: "East hedge" becomes the "East fence", and "Plum/gage
 * tree" the "Pear tree". `before` has the words for what it was, in any order. A name with none of
 * them stays as it is.
 */
export function renamedAs(name: string, before: readonly string[], now: string): string {
  // The longest first, so that "cooking apple" is not taken for an apple alone.
  const word = `(?:${[...before]
    .sort((a, b) => b.length - a.length)
    .map(escaped)
    .join('|')})(?![\\p{L}\\d])`;
  const found = new RegExp(`(?<![\\p{L}\\d])${word}(?:[\\s/&,]+${word})*`, 'iu').exec(name);
  if (!found) return name;
  const { index, 0: old } = found;
  return name.slice(0, index) + (index ? now.toLowerCase() : now) + name.slice(index + old.length);
}
