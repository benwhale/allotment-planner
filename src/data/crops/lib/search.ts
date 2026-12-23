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

/** How well a name answers a search: 0 is best, undefined is no match. */
function rank(name: string, query: string): number | undefined {
  if (name === query) return 0;
  const words = name.split(' ');
  const typed = query.split(' ');
  if (typed.map(singular).join(' ') === words.map(singular).join(' ')) return 0;
  if (name.startsWith(query)) return 1;
  if (` ${name}`.includes(` ${query}`)) return 2;
  // Every word typed starts or names some word, in any order: 'broccoli purple', 'beans'.
  const found = (q: string) => words.some((w) => w.startsWith(q) || singular(w) === singular(q));
  return typed.every(found) ? 3 : undefined;
}

/** The same with a typing slip or two forgiven in each word: 'brocolli', 'rubharb', 'leak'. */
function rankLoosely(name: string, query: string): number | undefined {
  const words = name.split(' ');
  const forgiven = query.split(' ').map((q) => {
    const limit = q.length >= 6 ? 2 : q.length >= 4 ? 1 : 0;
    // Compares with the start of longer words too, so a slip while still typing is found.
    return Math.min(
      ...words
        .flatMap((w) => [slips(q, w, limit), slips(q, w.slice(0, q.length), limit)])
        .map((n) => (n <= limit ? n : Number.POSITIVE_INFINITY)),
    );
  });
  const total = forgiven.reduce((a, b) => a + b, 0);
  return Number.isFinite(total) ? total : undefined;
}

/**
 * Crops whose name, other names or varieties match, best first. An empty search returns every crop
 * in the order given. Spelling slips are forgiven only when nothing matches exactly.
 */
export function searchCrops(crops: readonly Crop[], query: string): CropMatch[] {
  const wanted = normalise(query);
  if (!wanted) return crops.map((crop) => ({ crop }));
  const exact = find(crops, wanted, rank);
  return exact.length > 0 ? exact : find(crops, wanted, rankLoosely);
}

function find(crops: readonly Crop[], query: string, how: typeof rank): CropMatch[] {
  const matches = crops.flatMap((crop) => {
    // A crop's own name beats its other names, which beat its varieties and its Latin name.
    const names = [
      { text: crop.name, handicap: 0 },
      ...crop.aliases.map((text) => ({ text, handicap: 0.5 })),
      ...(crop.binomial ? [{ text: crop.binomial, handicap: 6 }] : []),
      ...crop.varieties.map((variety) => ({ text: variety.name, handicap: 4, variety })),
    ];
    let best: { score: number; variety?: Variety } | undefined;
    for (const { text, handicap, ...rest } of names) {
      const r = how(normalise(text), query);
      if (r === undefined) continue;
      if (!best || r + handicap < best.score) best = { score: r + handicap, ...rest };
    }
    return best ? [{ crop, ...best }] : [];
  });
  return matches
    .sort((a, b) => a.score - b.score)
    .map(({ crop, variety }) => (variety ? { crop, variety } : { crop }));
}
