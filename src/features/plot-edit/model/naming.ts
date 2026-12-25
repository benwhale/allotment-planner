/** Names for things that are turned into something else. */

const escaped = (word: string): string => word.replace(/[$()*+./?[\\\]^{|}]/g, '\\$&');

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
