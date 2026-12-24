/** Names for things that are added, copied or turned into something else. */

/** The name without the number at its end: "Bed 9" is a "Bed". */
const wordsOf = (name: string): string => name.replace(/\s+\d+$/, '');

/**
 * The next name in a row: "Bed 10" after Bed 9, and "Shed 2" after Shed. The name itself when
 * nothing is called that yet, with or without a number.
 */
export function nextName(name: string, taken: readonly string[]): string {
  const words = wordsOf(name);
  const numbers = taken
    .filter((other) => wordsOf(other).toLowerCase() === words.toLowerCase())
    .map((other) => Number(/\d+$/.exec(other)?.[0] ?? 1));
  return numbers.length === 0 ? name : `${words} ${Math.max(...numbers) + 1}`;
}

/** "East hedge" is the "East fence" once it is a fence. */
export function renamedAs(name: string, before: string, now: string): string {
  const at = name.toLowerCase().search(new RegExp(`\\b${before.toLowerCase()}\\b`));
  if (at < 0) return name;
  const word = at === 0 ? now : now.toLowerCase();
  return name.slice(0, at) + word + name.slice(at + before.length);
}
