/** What is known about each crop in each bed. Each answer is worked out once. */
import { type ConditionAdvice, conditionRules } from '../condition';
import type { FrostDates, ISODate } from '../types';
import type { Warmth } from '../weather/warmth';
import { isFiller, type Shared, shareWith } from './among';
import type { Entry } from './arrange';
import { placeTerms, type Term, timeTerms } from './fits';
import type { Part } from './parts';
import type { Site, Standing } from './sites';
import { type Chance, type Timing, timingOf, type Wanted } from './timing';

/** Crops and beds go by their number, and none of it depends on which others there are. */
export interface Knowledge {
  season: number;
  wanted: readonly Wanted[];
  sites: readonly Site[];
  /** When it can go in. */
  timing(crop: number, site: number): Timing;
  /** The same for a bed in the open. */
  usual(crop: number): Timing;
  /** What there is to say about a crop in a part of a bed at its best time. */
  termsAt(crop: number, site: number, part: Part): Term[];
  placeTerms(crop: number, site: number): Term[];
  timeTerms(crop: number, site: number, part: Part, chance: Chance): Term[];
  /** The days on which the soil of a bed is ready for a crop, if it is not yet at its best time. */
  soilWaits(crop: number, site: number): SoilWait[];
  /** How a crop would grow among another one, in that one's part of a bed. Null when it had better not. */
  among(crop: number, site: number, host: Standing | (Entry & { chance: Chance })): Shared | null;
  /** It takes the ground that the others leave. */
  isFiller(crop: number): boolean;
  /** The order in which crops are settled. It is the same in every bed, and whatever else is there. */
  byStart(a: Entry, b: Entry): number;
}

/** A day on which the soil is ready, and what it needs the time for. */
export interface SoilWait {
  day: ISODate;
  why: string;
}

const NEEDS_TIME: Partial<Record<ConditionAdvice['rule'], string>> = {
  'fresh-manure': 'for the manure to rot down',
  'green-manure-resting': 'for the green manure to rot down',
  'limed-potatoes': 'after the lime',
};

export function knowledgeOf(
  wanted: readonly Wanted[],
  sites: readonly Site[],
  {
    season,
    frost,
    today,
    household,
    warmth,
  }: {
    season: number;
    frost: FrostDates;
    today: ISODate;
    household: number | undefined;
    warmth?: Warmth | null | undefined;
  },
): Knowledge {
  const wish = (crop: number) => wanted[crop] as Wanted;
  const at = (site: number) => sites[site] as Site;
  const timingUnder = remember((crop: number, cover: Site['bed']['cover']) =>
    timingOf(wish(crop), cover, { frost, today, warmth }),
  );
  const timing = (crop: number, site: number) => timingUnder(crop, at(site).bed.cover);
  const placeOf = remember((crop: number, site: number) => placeTerms(wish(crop), at(site)));
  // A chance belongs to one crop.
  const times = new Map<Chance, Map<number, Term[]>>();
  const timeOf = (crop: number, site: number, part: Part, chance: Chance): Term[] => {
    const byPlace = times.get(chance) ?? new Map<number, Term[]>();
    times.set(chance, byPlace);
    const place = (site * 16 + part.from) * 16 + part.to;
    const found = byPlace.get(place) ?? timeTerms(wish(crop), at(site), { part, chance, season });
    byPlace.set(place, found);
    return found;
  };
  const usual = (crop: number) => timingUnder(crop, 'open');
  const starts = wanted.map(({ item }, crop) => {
    const { best, outlook } = usual(crop);
    return `${best?.from ?? outlook.start.from} ${item.id}`;
  });
  const fillers = wanted.map(isFiller);
  const shared = new Map<string, Shared | null>();
  const inOrder = starts.toSorted();
  const turns = starts.map((start) => inOrder.indexOf(start));
  return {
    season,
    wanted,
    sites,
    timing,
    usual,
    placeTerms: placeOf,
    timeTerms: timeOf,
    termsAt(crop, site, part) {
      const { best } = timing(crop, site);
      return best ? [...placeOf(crop, site), ...timeOf(crop, site, part, best)] : [];
    },
    soilWaits: remember((crop: number, site: number): SoilWait[] => {
      const { best, isDated } = timing(crop, site);
      if (!best || isDated) return [];
      const { bed, ledger } = at(site);
      const advice = conditionRules(bed, ledger, wish(crop).crop, best.from);
      return advice.flatMap(({ rule, level, until }) =>
        level !== 'tip' && until && until > best.from
          ? { day: until, why: NEEDS_TIME[rule] ?? 'for the soil' }
          : [],
      );
    }),
    among(crop, site, host) {
      const isThere = 'plantingId' in host;
      const { from, until } = isThere ? host : host.chance;
      const where = isThere ? host.plantingId : `${host.crop} ${host.part.from} ${host.part.to}`;
      const key = `${crop} ${site} ${where} ${from} ${until}`;
      let found = shared.get(key);
      if (found === undefined) {
        const main = isThere ? host : { ...wish(host.crop), chance: host.chance, part: host.part };
        const ground = { site: at(site), frost, today, household };
        found = shareWith(main, wish(crop), timing(crop, site), ground);
        shared.set(key, found);
      }
      return found;
    },
    isFiller: (crop) => fillers[crop] === true,
    byStart: (a, b) => (turns[a.crop] ?? 0) - (turns[b.crop] ?? 0),
  };
}

/** Works out each answer once. */
function remember<A, B, T extends object>(work: (a: A, b: B) => T): (a: A, b: B) => T {
  const known = new Map<A, Map<B, T>>();
  return (a, b) => {
    const row = known.get(a) ?? new Map<B, T>();
    known.set(a, row);
    const found = row.get(b) ?? work(a, b);
    row.set(b, found);
    return found;
  };
}
