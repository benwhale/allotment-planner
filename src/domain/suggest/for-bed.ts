/** "What could go here?": the crops that would do well on ground that is free, the best first. */
import { addDays, daysBetween, monthOf, yearOf } from '../dates';
import { area, intersectionArea } from '../geometry';
import { plantedItems } from '../grow-list';
import type { PlotRecords } from '../grow-list/beds';
import type { Dated } from '../grow-list/slot';
import { treesIn } from '../influences';
import { seasonAfter } from '../rotation';
import { firstStage, frostUnderCover, isPerennial, nextStart, type Start } from '../schedule';
import { varietyOn } from '../seeds';
import { isForBeds } from '../spacing';
import type {
  Bed,
  Crop,
  FrostDates,
  GrowItem,
  ISODate,
  Planting,
  Reason,
  SeedPacket,
  Shape,
  Suggestion,
  Variety,
} from '../types';
import type { Warmth } from '../weather/warmth';
import { createArranger, type Settled } from './arrange';
import { alreadyIn, needsCover } from './board';
import type { Drafted } from './drafted';
import type { Con } from './fits';
import { type Gap, gapsOf, YEAR_DAYS } from './free';
import { packetTo, wantedFrom } from './from-box';
import { judged } from './judge';
import { type Knowledge, knowledgeOf } from './knowledge';
import { INSIDE, maskOf } from './parts';
import { type Site, sitesFor } from './sites';
import { sizeIn, usualBedM2 } from './sizes';
import { FOR_GOOD, type Wanted } from './timing';
import { USUAL_CROPS } from './usual';
import { WEIGHTS } from './weights';

export interface SuggestInput {
  /** Every crop that the app knows. */
  crops: readonly Crop[];
  /** The grow list, of any season. */
  items: readonly GrowItem[];
  /** The seed box. */
  packets: readonly SeedPacket[];
  records: PlotRecords;
  /** The plot's own, before any cover. */
  frost: FrostDates;
  today: ISODate;
  /** What is usual on the plot, for the gaps between repeat sowings. */
  warmth?: Warmth | null | undefined;
  /** What a draft has for each bed, which counts as planned. */
  drafted?: Drafted;
  /** These plantings make way, so their ground is free. They stay in the history of the bed. */
  gone?: ReadonlySet<Planting['id']>;
}

/** A crop for a bed, with what the planting form needs to begin with it. */
export interface BedSuggestion extends Suggestion {
  crop: Crop;
  /** That of the grow list, or of the packet that it would be started from. */
  variety: Variety | undefined;
  /** Also of one that the library does not know. */
  varietyName: string | undefined;
  /** It is on the grow list, and has no place yet. */
  item: GrowItem | null;
  /** There is seed of it, or whatever else it is started from. */
  packet: SeedPacket | null;
  /** The dates of its first sowing. */
  dated: Dated;
  /** With its repeat sowings, if the grow list asks for them. */
  sowings: readonly Dated[];
  /**
   * For one that can be started now on ground that nothing else is waiting for: until when that is
   * worth doing, as for the crop anywhere else.
   */
  start?: Start;
  /** What speaks against it, the most serious first. `cautions` has the reasons of all of them. */
  cons: Con[];
  /** Small things against it, which are no warnings. */
  notes: Reason[];
  /** The growing season that it is for. */
  season: number;
}

/** Our own judgements, on the scale of `WEIGHTS`. */
const COUNTS = {
  /** On the grow list, and called a must-have there. */
  listed: 45,
  mustHave: 60,
  inBox: 30,
  /** For each week that the ground lies idle before it goes in. */
  idleWeek: 2,
  mostIdle: 45,
  /** One that most plots have. Without this the rare ones win as often. */
  usual: 14,
  /** It is grown on the plot that season already, and the list does not ask for more. */
  repeated: 20,
  /** Crops that are more to look at than to eat, and those that only feed the soil. */
  category: { veg: 0, fruit: 0, herb: -12, flower: -22, 'green-manure': -28 },
  /** Another one of the same family is further up the list. */
  sameFamily: 14,
  /** It is offered for another gap already, for each of them. */
  offered: 12,
} as const;

const COVERS: readonly Bed['cover'][] = ['greenhouse', 'polytunnel'];

/** A crop that could be suggested. */
interface Candidate extends Wanted {
  isListed: boolean;
}

/** They do need warmth, but can crop in the open on a good plot. So that is for their owner to ask. */
const BETTER_COVERED: ReadonlySet<string> = new Set(['aubergine', 'chilli', 'sweet-pepper']);

const growsOutside = (one: Candidate): boolean =>
  !needsCover(one) && (one.isListed || !BETTER_COVERED.has(one.crop.id));

/** The beds for crops of a season: not those for what stays, for trees or seedlings, or that rest. */
export const sitesOf = (
  {
    records,
    frost,
    today,
    drafted,
    gone,
  }: Pick<SuggestInput, 'records' | 'frost' | 'today' | 'drafted' | 'gone'>,
  season: number,
): Site[] =>
  sitesFor({ records, season, frost, today })
    .filter(({ bed }) => treesIn(bed, records.trees).length === 0)
    .map((site) => ({
      ...site,
      standing: [
        ...site.standing.filter(({ plantingId }) => !gone?.has(plantingId)),
        ...(drafted?.get(site.bed.id) ?? []),
      ],
    }));

/**
 * What could go into a bed from a day on, or once there is ground free for it. Null when there is none
 * in the year after that, or when the bed is not for crops of a season. With a region it is about the
 * ground that is free there, which can be larger. `isFor` picks before each crop is left with only the
 * better one of its seasons, so that a crop is not lost for a season in which nobody asked for it.
 */
export function suggestForBed(
  bedId: Bed['id'],
  date: ISODate,
  input: SuggestInput,
  most = 8,
  { region, isFor }: { region?: Shape; isFor?: (one: BedSuggestion, gap: Gap) => boolean } = {},
): { gap: Gap; suggestions: BedSuggestion[] } | null {
  const site = sitesOf(input, seasonAfter(date)).find(({ bed }) => bed.id === bedId);
  const from = date < input.today ? input.today : date;
  const gap = site && gapAt(gapsOf(site, from, addDays(from, YEAR_DAYS)), region);
  if (!gap) return null;
  const [all = []] = suitedTo([gap], input);
  const wanted = isFor ? all.filter((one) => isFor(one, gap)) : all;
  return { gap, suggestions: mixed([wanted], most)[0] ?? [] };
}

/** The first gap that has at least half of a region, or else the one that has most of it. */
function gapAt(gaps: readonly Gap[], region: Shape | undefined): Gap | undefined {
  if (!region) return gaps[0];
  const shareIn = ({ ground }: Gap) => intersectionArea(region, ground) / Math.max(1, area(region));
  const [most] = gaps.toSorted((a, b) => shareIn(b) - shareIn(a));
  return gaps.find((gap) => shareIn(gap) >= 0.5) ?? (most && shareIn(most) > 0 ? most : undefined);
}

/** The best crops for each of these gaps, as if it were the only one. */
export const suggestEach = (
  gaps: readonly Gap[],
  input: SuggestInput,
  most: number,
): BedSuggestion[][] =>
  suitedTo(gaps, input).map((all) => mixed([all], most)[0] as BedSuggestion[]);

/**
 * The best crops for each of these gaps, in the same order, shared out between them. Each crop is offered where it does best,
 * so that the gaps do not all get the same ones.
 */
export const suggestFor = (
  gaps: readonly Gap[],
  input: SuggestInput,
  most: number,
): BedSuggestion[][] => mixed(suitedTo(gaps, input), most);

/** Everything that would do in each of the gaps. */
function suitedTo(gaps: readonly Gap[], input: SuggestInput): BedSuggestion[][] {
  const bySeason = new Map<number, number[]>();
  for (const [at, { from }] of gaps.entries()) {
    for (const season of seasonsFrom(from)) {
      bySeason.set(season, [...(bySeason.get(season) ?? []), at]);
    }
  }
  const found: BedSuggestion[][] = gaps.map(() => []);
  for (const [season, those] of bySeason) {
    const lists = inSeason(
      those.map((at) => gaps[at] as Gap),
      season,
      input,
    );
    for (const [i, at] of those.entries()) found[at]?.push(...(lists[i] ?? []));
  }
  return found;
}

/**
 * Ground that comes free in summer or autumn can still take a crop of this season, and a green manure
 * counts for the year in which it is sown. It can also wait for one of the next, such as garlic.
 */
function seasonsFrom(day: ISODate): number[] {
  const [year, month] = [yearOf(day), monthOf(day)];
  if (month < 7) return [year];
  return month > 10 ? [year + 1] : [year, year + 1];
}

function inSeason(gaps: readonly Gap[], season: number, input: SuggestInput): BedSuggestion[][] {
  const { frost, today } = input;
  const all = sitesOf(input, season);
  const scale = { bedM2: usualBedM2(all), household: input.records.plot.household };
  const wanted = candidatesFor(season, input);
  const grown = new Set(
    inPlan(input).flatMap((row) => (row.seasonYear === season ? row.cropId : [])),
  );
  // The free ground stands for the bed, so that its parts are those of the gap.
  const found = gaps.flatMap((gap) => {
    const site = all.find(({ bed }) => bed.id === gap.bed.id);
    return site ? { gap, site: withinGap(site, gap) } : [];
  });
  const sites = found.map(({ site }) => site);
  const known = notBefore(
    knowledgeOf(wanted, sites, {
      season,
      frost,
      today,
      household: input.records.plot.household,
      warmth: input.warmth,
    }),
    found.map(({ gap }) => gap.from),
  );
  const arranger = createArranger(known, { held: new Map() });
  const lists = new Map(
    found.map(({ gap, site }, at) => {
      const list = wanted.flatMap((candidate, crop): BedSuggestion[] => {
        if (!COVERS.includes(site.bed.cover) && !growsOutside(candidate)) return [];
        // A few of them are enough where there is no room for more.
        const size = sizeIn(candidate, site, scale) ?? sizeIn(candidate, site, scale, 'little');
        if (size === null) return [];
        const settled = arranger.settle(at, [{ crop, part: { from: 0, to: size } }])?.settled[0];
        if (!settled) return [];
        const one = suggested(candidate, settled, {
          gap,
          season,
          grown,
          now: { frost: frostUnderCover(frost, site.bed.cover), today },
        });
        return one ? [one] : [];
      });
      return [gap, list] as const;
    }),
  );
  return gaps.map((gap) => lists.get(gap) ?? []);
}

/** What is planted or planned, and what a draft would plan. */
const inPlan = ({ records, drafted }: SuggestInput): Planting[] => [
  ...records.plantings,
  ...[...(drafted?.values() ?? [])].flat().map(({ row }) => row),
];

function candidatesFor(season: number, input: SuggestInput): Candidate[] {
  const { crops, items, packets, records, frost, today } = input;
  const planted = plantedItems(inPlan(input));
  const box = { packets, records, frost, today };
  const bedOf = alreadyIn({ items, records, season, frost, today });
  const listed = items.filter(
    (item) =>
      item.seasonYear === season &&
      !planted.has(item.id) &&
      item.leftOut !== season &&
      !bedOf(item),
  );
  const asked = new Set(listed.map(({ cropId }) => cropId));
  // Their owner does not want them this season.
  const leftOut = new Set(
    items.flatMap(({ cropId, leftOut }) => (leftOut === season ? cropId : [])),
  );
  const common = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0, plotId: '' };
  const others = crops
    .filter(({ id }) => !asked.has(id) && !leftOut.has(id))
    .map(({ id }): GrowItem => ({ ...common, id: `any:${id}`, cropId: id, seasonYear: season }));
  return [...listed, ...others].flatMap((item): Candidate[] => {
    const crop = records.crop(item.cropId);
    // What stays for years is for its owner to choose a bed for.
    if (!crop || !isForBeds(crop) || isPerennial(crop)) return [];
    return [{ ...wantedFrom(box, item, crop), isListed: asked.has(crop.id) }];
  });
}

/** A bed as if the gap were all of it. What stands beside that is not in its way, only its company. */
const withinGap = (site: Site, { ground }: Gap): Site => ({
  ...site,
  ground,
  areaM2: area(ground) / 10_000,
  standing: site.standing.map((one) => ({ ...one, mask: maskOf(ground, one.region) & INSIDE })),
});

/** The same knowledge, but nothing goes in before the ground is free. */
function notBefore(known: Knowledge, days: readonly ISODate[]): Knowledge {
  const later = new Map<string, ReturnType<Knowledge['timing']>>();
  return {
    ...known,
    timing(crop, site) {
      const key = `${crop} ${site}`;
      const found = later.get(key);
      if (found) return found;
      const timing = known.timing(crop, site);
      const day = days[site] as ISODate;
      const { best, isDated, between } = timing;
      const isTooSoon = best !== null && best.from < day;
      const moved = isTooSoon
        ? { ...timing, best: isDated ? null : between(day, FOR_GOOD) }
        : timing;
      later.set(key, moved);
      return moved;
    },
  };
}

function suggested(
  { crop: some, variety, item, isListed, packet }: Candidate,
  { chance, terms }: Settled,
  {
    gap,
    season,
    grown,
    now,
  }: {
    gap: Gap;
    season: number;
    grown: ReadonlySet<string>;
    now: Pick<SuggestInput, 'frost' | 'today'>;
  },
): BedSuggestion | null {
  const { method } = chance;
  const [dated] = chance.sowings;
  const window = dated?.plan[firstStage(method)];
  if (!dated || !window || (gap.until !== null && chance.from >= gap.until)) return null;
  const { pros, cons, notes } = judged(terms);
  const idle = Math.max(0, daysBetween(growingFrom(gap.from), chance.from) / 7) * COUNTS.idleWeek;
  const score =
    terms.reduce((sum, { points }) => sum + points, 0) +
    // A draft starts a crop late when it could have had another bed. Here the ground sets the day, and
    // what starting then costs of the harvest is in `lost`.
    WEIGHTS.late * chance.late ** 2 +
    COUNTS.category[some.category] +
    (USUAL_CROPS.has(some.id) ? COUNTS.usual : 0) +
    (packet ? COUNTS.inBox : 0) +
    (isListed ? listedPoints(item) : 0) -
    (!isListed && grown.has(some.id) ? COUNTS.repeated : 0) -
    Math.min(COUNTS.mostIdle, idle);
  const fromBox = packetTo({ packet }, method);
  const onPacket = fromBox && packet ? varietyOn(packet) : undefined;
  const isNamed = item.varietyId !== undefined || item.varietyName !== undefined;
  // What a packet says does not go for plants from a shop.
  const known = isNamed || fromBox ? variety : undefined;
  const start = nextStart({ crop: some, variety: known, method }, now.frost, now.today);
  const { from } = window;
  const isOpen = from <= now.today && start.isOpen && gap.until === null;
  return {
    key: `suggest:${gap.bed.id}:${isListed ? item.id : some.id}:${season}`,
    cropId: some.id,
    methodId: method.id,
    bedId: gap.bed.id,
    window,
    score,
    reasons: pros,
    cautions: cons.flatMap(({ reasons }) => reasons),
    cons,
    notes,
    crop: some,
    variety: known,
    varietyName: known?.name ?? item.varietyName ?? onPacket?.varietyName,
    item: isListed ? item : null,
    packet: fromBox,
    dated,
    sowings: chance.sowings,
    ...(isOpen && !item.start && { start }),
    season,
  };
}

/**
 * The best for each gap, but not all of one family, nor the same ones for every gap. The best pair of
 * a crop and a gap goes first. One that comes up for two seasons is there once.
 */
function mixed(lists: readonly (readonly BedSuggestion[])[], most: number): BedSuggestion[][] {
  const left = lists.map((list) => [...list]);
  const chosen = lists.map((): BedSuggestion[] => []);
  const offered = new Map<string, number>();
  const idOf = ({ item, cropId }: BedSuggestion) => item?.id ?? cropId;
  const worth = (one: BedSuggestion, others: readonly BedSuggestion[]) => {
    const kin = others.filter(({ crop }) => crop.family === one.crop.family).length;
    const again = offered.get(idOf(one)) ?? 0;
    // What is on the list is wanted once.
    const listed = one.item ? listedPoints(one.item) : 0;
    return (
      one.score -
      (one.item ? 0 : kin * COUNTS.sameFamily) -
      again * COUNTS.offered -
      (again > 0 ? listed : 0)
    );
  };
  for (;;) {
    let best: { at: number; one: BedSuggestion; points: number } | null = null;
    for (const [at, list] of left.entries()) {
      const others = chosen[at] ?? [];
      if (others.length >= most) continue;
      for (const one of list) {
        const points = worth(one, others);
        if (!best || points > best.points) best = { at, one, points };
      }
    }
    if (!best) return chosen;
    const { at, one } = best;
    chosen[at]?.push(one);
    offered.set(idOf(one), (offered.get(idOf(one)) ?? 0) + 1);
    left[at] = (left[at] ?? []).filter((other) => idOf(other) !== idOf(one));
  }
}

/** Ground that is bare in winter is not idle: hardly anything grows then. */
function growingFrom(day: ISODate): ISODate {
  const month = monthOf(day);
  if (month > 2 && month < 11) return day;
  return `${yearOf(day) + (month > 2 ? 1 : 0)}-03-01`;
}

const listedPoints = ({ mustHave }: GrowItem) => (mustHave ? COUNTS.mustHave : COUNTS.listed);
