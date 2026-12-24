import type { Crop, Variety } from '../../../domain/types';

export interface CropMatch {
  crop: Crop;
  /** Set when it was the variety's name that matched. */
  variety?: Variety;
}

/** 'Purple-Sprouting  Broccoli' and 'purple sprouting broccoli' are the same thing to a searcher. */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’‘]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** 'tomatoes' → 'tomato', 'beans' → 'bean', 'radishes' → 'radish', 'berries' → 'berry'. */
function singular(word: string): string {
  if (word.length < 4 || word.endsWith('ss') || word.endsWith('us')) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(?:oes|shes|ches|xes)$/.test(word)) return word.slice(0, -2);
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

/** Single-letter slips between two words, counting a swapped pair as one. Stops above `limit`. */
function slips(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let older: number[] = [];
  let old = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min((old[j] ?? 0) + 1, (row[j - 1] ?? 0) + 1, (old[j - 1] ?? 0) + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, (older[j - 2] ?? 0) + 1);
      }
      row.push(best);
    }
    older = old;
    old = row;
  }
  return old[b.length] ?? limit + 1;
}

/** How far a typed word is from a word in a name: 0 when it fits, undefined when it does not. */
type Compare = (typed: string, word: string) => number | undefined;

/** The word itself, the start of it, or its plural. */
const exactly: Compare = (typed, word) =>
  word.startsWith(typed) || singular(word) === singular(typed) ? 0 : undefined;

/**
 * The same with a typing slip or two forgiven: 'brocolli', 'rubharb', 'leak'. A word that some name
 * already spells that way is not a slip, so 'sweet potato' never turns into a tomato.
 */
const loosely =
  (known: ReadonlySet<string>): Compare =>
  (typed, word) => {
    if (known.has(typed)) return exactly(typed, word);
    const limit = typed.length >= 6 ? 2 : typed.length >= 4 ? 1 : 0;
    // Compares with the start of longer words too, so a slip while still typing is found. People
    // rarely slip on the first letter, so there it has to match, or short words would find anything.
    const begun =
      typed[0] === word[0] ? slips(typed, word.slice(0, typed.length), limit) : limit + 1;
    const n = Math.min(slips(typed, word, limit), begun);
    return n <= limit ? n : undefined;
  };

/** The nearest of several words, or undefined when none will do. */
function nearest(typed: string, words: readonly string[], compare: Compare): number | undefined {
  const found = words.flatMap((w) => compare(typed, w) ?? []);
  return found.length > 0 ? Math.min(...found) : undefined;
}

const joined = (text: string) => singular(text.replaceAll(' ', ''));

/** How well one name answers a search: 0 is best, undefined is no match. */
function rank(name: string, query: string, compare: Compare): number | undefined {
  const words = name.split(' ');
  const typed = query.split(' ');
  if (compare === exactly) {
    if (name === query) return 0;
    if (typed.map(singular).join(' ') === words.map(singular).join(' ')) return 0;
    if (joined(name) === joined(query)) return 0.5; // 'runnerbean', 'beet root'
    if (name.startsWith(query)) return 1;
    if (` ${name}`.includes(` ${query}`)) return 2;
  }
  // Every word typed starts or names some word, in any order: 'broccoli purple', 'beans'.
  let total = compare === exactly ? 3 : 0;
  for (const t of typed) {
    const n = nearest(t, words, compare);
    if (n === undefined) return undefined;
    total += n;
  }
  return total;
}

/** A crop and its variety typed together, in either order: 'victoria plum', 'little gem lettuce'. */
function rankTogether(
  crop: readonly string[],
  variety: readonly string[],
  query: string,
  compare: Compare,
): number | undefined {
  let total = 0;
  let ofCrop = 0;
  let ofVariety = 0;
  for (const typed of query.split(' ')) {
    const inVariety = nearest(typed, variety, compare);
    const inCrop = nearest(typed, crop, compare);
    if (inVariety !== undefined && inVariety <= (inCrop ?? Number.POSITIVE_INFINITY)) {
      ofVariety++;
      total += inVariety;
    } else if (inCrop !== undefined) {
      ofCrop++;
      total += inCrop;
    } else return undefined;
  }
  return ofCrop > 0 && ofVariety > 0 ? total : undefined;
}

/** Words that say how a thing is sold rather than what it is. */
const PACKAGING = new Set(['seed', 'seeds', 'plant', 'plants', 'tree', 'trees', 'f1', 'organic']);

/**
 * Crops whose name, other names or varieties match, best first. An empty search returns every crop
 * in the order given. Spelling slips are forgiven only when nothing matches exactly, and a variety
 * that the library does not know still finds its crop when the crop is named as well.
 */
export function searchCrops(crops: readonly Crop[], query: string): CropMatch[] {
  const wanted = normalise(query);
  if (!wanted) return crops.map((crop) => ({ crop }));
  const bare = wanted.split(' ').filter((w) => !PACKAGING.has(w));
  const tries = bare.length > 0 && bare.join(' ') !== wanted ? [wanted, bare.join(' ')] : [wanted];
  const search = (compare: Compare) => {
    for (const q of tries) {
      const found = find(crops, q, compare);
      if (found.length > 0) return found;
    }
    return undefined;
  };
  const found = search(exactly) ?? search(loosely(wordsIn(crops)));
  return found ?? crops.filter((crop) => isNamedIn(crop, bare)).map((crop) => ({ crop }));
}

/** Every word that names a crop or a variety. */
const wordsIn = (crops: readonly Crop[]): ReadonlySet<string> =>
  new Set(
    crops
      .flatMap((c) => [c.name, ...c.aliases, ...c.varieties.map((v) => v.name)])
      .flatMap((name) => normalise(name).split(' '))
      .flatMap((w) => [w, singular(w)]),
  );

/** Whether every word of one of the crop's names was typed: 'gladiatrix parsnip'. */
function isNamedIn(crop: Crop, typed: readonly string[]): boolean {
  const said = new Set(typed.map(singular));
  return [crop.name, ...crop.aliases].some((name) =>
    normalise(name)
      .split(' ')
      .every((w) => said.has(singular(w))),
  );
}

/**
 * What was typed beside the crop's whole name: 'Purple Haze' in 'carrot purple haze'. It is the name
 * of a variety that the library does not know. Undefined when there is none.
 */
export function varietyIn(query: string, crop: Crop): string | undefined {
  const words = query.trim().split(/\s+/);
  if (!isNamedIn(crop, words.map(normalise))) return undefined;
  const own = new Set(
    [crop.name, ...crop.aliases].flatMap((name) => normalise(name).split(' ')).map(singular),
  );
  const others = words.filter((word) => {
    const plain = normalise(word);
    return plain && !own.has(singular(plain)) && !PACKAGING.has(plain);
  });
  return others.length > 0 ? asName(others.join(' ')) : undefined;
}

/** As it is on the packet: 'purple haze' becomes 'Purple Haze'. Capitals that were typed stay. */
export const asName = (typed: string): string =>
  typed === typed.toLowerCase() ? typed.replace(/(^|\s)\S/g, (c) => c.toUpperCase()) : typed;

function find(crops: readonly Crop[], query: string, compare: Compare): CropMatch[] {
  const matches = crops.flatMap((crop) => {
    // A crop's own name beats its other names, which beat its varieties and its Latin name.
    const names: { text: string; handicap: number; variety?: Variety }[] = [
      { text: crop.name, handicap: 0 },
      ...crop.aliases.map((text) => ({ text, handicap: 0.5 })),
      ...(crop.binomial ? [{ text: crop.binomial, handicap: 6 }] : []),
      ...crop.varieties.map((variety) => ({ text: variety.name, handicap: 4, variety })),
    ];
    let best: { score: number; variety?: Variety } | undefined;
    const offer = (rank: number | undefined, handicap: number, variety?: Variety) => {
      if (rank === undefined || (best && best.score <= rank + handicap)) return;
      best = { score: rank + handicap, ...(variety && { variety }) };
    };
    for (const { text, handicap, variety } of names) {
      offer(rank(normalise(text), query, compare), handicap, variety);
    }
    if (query.includes(' ')) {
      const own = [crop.name, ...crop.aliases].flatMap((n) => normalise(n).split(' '));
      for (const variety of crop.varieties) {
        // Behind a variety whose own name begins this way: 'red f' is Red Fire, not a first early.
        offer(rankTogether(own, normalise(variety.name).split(' '), query, compare), 5.5, variety);
      }
    }
    return best ? [{ crop, ...best }] : [];
  });
  return matches
    .sort((a, b) => a.score - b.score)
    .map(({ crop, variety }) => (variety ? { crop, variety } : { crop }));
}
