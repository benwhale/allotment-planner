import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { GOOD_TOGETHER } from '@/data/tables/sharing';
import { addDays } from '@/domain/dates';
import { localBedShape } from '@/domain/geometry';
import { isTooLate } from '@/domain/grow-list';
import type { BedChoice, PlotRecords } from '@/domain/grow-list/beds';
import { setOut } from '@/domain/grow-list/plots';
import {
  firstStage,
  frostUnderCover,
  nextPlan,
  successionPlan,
  usualMethod,
} from '@/domain/schedule';
import { garlic, kale, leek, lettuce } from '@/domain/schedule/test-crops';
import { hostIdOf, isOverfull } from '@/domain/sharing';
import { startedFrom } from '@/domain/sharing/test-bed';
import { fitPlants, isForBeds, usualLayout } from '@/domain/spacing';
import { type BedSuggestion, suggestForBed } from '@/domain/suggest';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import { frost, planting, plot } from '@/test/drafting';
import { createJoin, type Grown, grownFrom } from '../model/grown';
import { aBed, aGrown, aRow, growing } from '../model/test-grown';
import { createFlags } from './flags';
import {
  bedsForHand,
  type Hand,
  type Held,
  handFrom,
  type Landing,
  landIn,
  lateFor,
  type Sketched,
} from './hand';

const today = '2026-12-24';
const bed = { ...aBed, name: 'Bed 1', plotId: 'plot' } as Bed;
const other = { ...bed, id: 'other', name: 'Bed 2' } as Bed;
const item = {
  id: 'leeks',
  plotId: 'plot',
  cropId: 'leek',
  seasonYear: 2027,
} as GrowItem;
const sketched = (over: Partial<Sketched> = {}): Sketched => ({
  all: [],
  items: [item],
  beds: [bed, other],
  growing: growing(today),
  ...over,
});
const leeks = (over: Partial<Grown['row']> = {}) =>
  aGrown(today, leek, { id: 'plan', growItemId: 'leeks', ...over });
const plan: Held = { kind: 'plan', id: 'plan' };

describe('a crop that was suggested for a bed', () => {
  const day = '2027-04-12';

  it('lands as it was suggested: by the same way, on the same dates, from the same packet', () => {
    const cabbage = planting('summer-cabbage', bed.id, {
      seasonYear: 2027,
      plan: { clear: { from: '2027-07-01', to: '2027-07-01' } },
      actual: { plantOut: '2027-04-10' },
    });
    const records = plot({ beds: [bed], plantings: [cabbage] });
    const { crops } = builtInCatalogue;
    const input = { crops, items: [], packets: [], records, frost, today: day };
    const isFor = ({ season }: BedSuggestion) => season === 2027;
    const { suggestions = [] } = suggestForBed(bed.id, day, input, 200, { isFor }) ?? {};
    expect(suggestions.length).toBeGreaterThan(20);
    const growing = { catalogue: builtInCatalogue, beds: [bed], harvests: [], frost, today: day };
    const now = sketched({
      items: [],
      all: createJoin()([cabbage], growing),
      beds: [bed],
      growing,
    });
    const packet = { id: 'packet' };
    for (const { crop, variety, methodId, dated, season } of suggestions) {
      const method = crop.methods.find(({ id }) => id === methodId);
      const wanted = { seasonYear: season, varietyId: variety?.id };
      const subject = { crop, method, dates: dated, packetId: packet.id, item: wanted };
      const landing = landIn(subject, bed, null, now, 2027);
      const [first] = landing.proposal.sowings;
      expect({ id: crop.id, way: landing.proposal.wish.method.id, ...first?.plan }).toEqual({
        id: crop.id,
        way: methodId,
        ...dated.plan,
      });
      expect(landing.variety.packetId).toBe(packet.id);
    }
  });
});

describe('what is in hand', () => {
  it('is a crop on the grow list, until that has a bed', () => {
    const held: Held = { kind: 'item', id: 'leeks' };
    expect(handFrom(held, sketched())).toMatchObject({
      name: 'Leek',
      wanted: { seasonYear: 2027 },
    });
    expect(handFrom(held, sketched({ all: [leeks()] }))).toBeNull();
    expect(handFrom({ ...held, id: 'gone' }, sketched())).toBeNull();
  });

  it('is any crop of the library that grows in beds, for the season that it can next be had', () => {
    const held: Held = { kind: 'crop', id: 'garlic' };
    const hand = handFrom(held, sketched({ items: [] }));
    expect(hand).toMatchObject({ held, name: 'Garlic', wanted: { seasonYear: 2027 } });
    expect(hand?.subject.plan).toBeUndefined();
    expect(handFrom({ kind: 'crop', id: 'apple' }, sketched())).toBeNull();
    expect(handFrom({ kind: 'crop', id: 'gone' }, sketched())).toBeNull();
  });

  it('is a plan with the sowings that nobody has made, until it is sown itself', () => {
    const series = { successionGroupId: 'plan', methodId: 'direct-sow' } as const;
    const sowings = [0, 1, 2].map((n) =>
      aGrown(today, lettuce, {
        ...series,
        id: n === 0 ? 'plan' : `plan-${n}`,
        successionIndex: n,
        ...(n === 0 && { actual: { sowDirect: '2026-12-01' } }),
      }),
    );
    const now = sketched({ all: sowings });
    expect(handFrom(plan, now)).toBeNull();
    const hand = handFrom({ kind: 'plan', id: 'plan-2' }, now);
    expect(hand?.subject.plan?.plantings.map(({ row }) => row.id)).toEqual(['plan-1', 'plan-2']);
    expect(hand?.subject.plan?.bed).toEqual(bed);
  });
});

describe('where it lands', () => {
  const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;

  it('is the end of the bed that is pointed at', () => {
    const now = sketched({ items: [{ ...item, amount: 'little' }] });
    const hand = handFrom({ kind: 'item', id: 'leeks' }, now);
    if (!hand) throw new Error('nothing in hand');
    const regionAt = (x: number) =>
      landIn(hand.subject, bed, { x, y: 120 }, now, 2027).proposal.sowings[0]?.region;
    const [left, right] = [regionAt(50), regionAt(330)];
    expect(left).toMatchObject({ x: 0 });
    expect(right).toMatchObject({ type: 'rect' });
    if (right?.type === 'rect') expect(right.x + right.w).toBe(300);
  });

  it('is the other end for a plan that moves in its own bed, with as many plants', () => {
    const planned = leeks({ region: half, plantCount: 40 });
    const now = sketched({ all: [planned] });
    const hand = handFrom(plan, now);
    if (!hand) throw new Error('nothing in hand');
    const there = landIn(hand.subject, bed, { x: 330, y: 120 }, now, 2027);
    expect(there.isSame).toBe(false);
    expect(there.instead).toEqual([planned]);
    const [sowing] = there.proposal.sowings;
    expect(sowing?.fit.count).toBe(40);
    expect(sowing?.region?.type === 'rect' && sowing.region.x).toBeGreaterThan(100);
  });

  it('is where it was when it has all of its bed', () => {
    const now = sketched({ all: [leeks()] });
    const hand = handFrom(plan, now);
    if (!hand) throw new Error('nothing in hand');
    expect(landIn(hand.subject, bed, { x: 330, y: 120 }, now, 2027).isSame).toBe(true);
    expect(landIn(hand.subject, other, { x: 330, y: 120 }, now, 2027).isSame).toBe(false);
  });

  it('is beside what is there at that time', () => {
    // Garlic stands until July, so leeks that go out in June have half of the bed.
    const now = sketched({
      items: [{ ...item, plants: 20 }],
      all: [
        aGrown(today, garlic, { id: 'garlic', region: half, actual: { plantOut: '2026-10-20' } }),
      ],
    });
    const hand = handFrom({ kind: 'item', id: 'leeks' }, now);
    if (!hand) throw new Error('nothing in hand');
    const { proposal } = landIn(hand.subject, bed, { x: 60, y: 120 }, now, 2027);
    const region = proposal.sowings[0]?.region;
    expect(region?.type === 'rect' && region.x).toBeGreaterThanOrEqual(150);
  });
});

// ── The sign on a bed, and what happens there ────────────────────────────────

const library = (day: string) => growing(day, { catalogue: builtInCatalogue });
const known = (id: string) => builtInCatalogue.crop(id) as Crop;

/** Everything that the ranking of the beds goes by. */
const recordsOf = ({ all, beds, growing: { catalogue } }: Sketched): PlotRecords => ({
  plot: { northBearingDeg: 0 },
  trees: [],
  areas: [],
  structures: [],
  beds,
  plantings: all.map(({ row }) => row),
  harvests: [],
  amendments: [],
  problemLogs: [],
  crop: catalogue.crop,
  variety: catalogue.variety,
});

/** A crop on the grow list for 2027, which is sketched, in hand. */
function inHand(crop: Crop, now: Sketched, over: Partial<GrowItem> = {}): Hand {
  const items = [{ ...item, id: 'wanted', cropId: crop.id, ...over }];
  const hand = handFrom({ kind: 'item', id: 'wanted' }, { ...now, items });
  if (!hand) throw new Error(`${crop.id} is not in hand`);
  return hand;
}

const choiceOf = (hand: Hand, now: Sketched, id = bed.id) =>
  bedsForHand(hand, recordsOf(now), now.growing).find((c) => c.bed.id === id) as BedChoice;

/** The same plot once what was in hand is stored, with what that takes in. */
function put(
  { proposal: { crop, wish, sowings }, followers }: Landing,
  now: Sketched,
  day: string,
): Sketched {
  const on = (one: Crop, over: Partial<Grown['row']>) =>
    aGrown(day, one, over, { catalogue: builtInCatalogue });
  const idOf = (n: number) => `${now.all.length + n}`;
  const rows = sowings.map(({ plan, pinned, region, seasonYear, fit }, n) =>
    on(crop, {
      id: idOf(n),
      methodId: wish.method.id,
      layout: wish.layout,
      ...(wish.among && { hostId: hostIdOf(wish.among) }),
      plan,
      pinned,
      region,
      seasonYear,
      ...setOut(fit),
    }),
  );
  const there = now.all.map((one) => {
    const taken = followers.find(({ before }) => before.row.id === one.row.id);
    return taken ? on(one.crop, { ...one.row, ...taken.fields, hostId: idOf(0) }) : one;
  });
  return { ...now, all: [...there, ...rows] };
}

/** What the tiles warn of, by the plan that they stand for. */
function flagged(now: Sketched): Record<string, string> {
  const { plantings, amendments, problemLogs, crop: crops, ...around } = recordsOf(now);
  const advice = { ...now.growing, plantings, amendments, problemLogs, crops, around };
  const growing = { ...now.growing, catalogue: builtInCatalogue };
  return createFlags()({ ...now, growing, advice });
}

/**
 * Plans for a crop that has all of the other bed, also with repeat sowings, and days around their
 * time.
 */
function plansFor(crop: Crop, cover: Bed['cover'] = 'open') {
  const frost = frostUnderCover(library(today).frost, cover);
  const method = usualMethod({ crop, variety: undefined }, frost, '2027-01-02');
  const choice = { crop, variety: undefined, method };
  const next = nextPlan(choice, frost, '2027-01-02');
  const { from, to } = next[firstStage(method)] ?? { from: today, to: today };
  const layout = usualLayout(crop);
  const { count } = fitPlants(localBedShape(other.shape), crop.spacing, layout);
  const row = (plan: Grown['row']['plan'], n: number, group?: string) => ({
    id: n === 0 ? 'plan' : `plan-${n}`,
    bedId: other.id,
    methodId: method.id,
    seasonYear: 2027,
    plantCount: count,
    layout,
    plan,
    ...(group && { successionGroupId: group, successionIndex: n }),
  });
  const options = { firstSow: from, count: 3, intervalDays: 14 };
  const { sowings } = successionPlan(choice, frost, options);
  const beds = [{ ...other, cover }];
  const grown = (rows: ReturnType<typeof row>[]) => (day: string) =>
    rows.map((over) => aGrown(day, crop, over, { catalogue: builtInCatalogue, beds }));
  return {
    days: [-3, 4, 24, 38].map((n) => addDays(to, n)),
    plans: [
      grown([row(next, 0)]),
      ...(crop.succession ? [grown(sowings.map(({ plan }, n) => row(plan, n, 'again')))] : []),
    ],
  };
}

/** Garlic until the summer in one half of the bed, and leeks from then on in the other. */
const inItsWay = (day: string) =>
  [
    aRow(known('garlic'), {
      id: 'garlic',
      methodId: 'autumn-sets',
      plan: {},
      actual: { plantOut: '2026-10-20' },
      region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    }),
    aRow(known('leek'), {
      id: 'leeks',
      plan: { plantOut: { from: '2027-06-10', to: '2027-06-20' } },
      region: { type: 'rect', x: 150, y: 0, w: 130, h: 120 },
    }),
  ].map((row) => grownFrom(row, library(day)) as Grown);

/** What the sign on a bed promises about its ground, and what a crop has there once it is in. */
function promised({ room }: Pick<BedChoice, 'room'>): string {
  if (room === 'full') return 'no room';
  if (room === 'little') return 'little room';
  return room === 'later' || room === 'shared' ? room : 'room';
}
function found({ proposal, fewer, followers }: Landing): string {
  const { space, follows, wish, upset = [] } = proposal;
  if (space === 'none') return 'no room';
  if (space !== 'enough' || fewer) return 'little room';
  // Whoever shares the ground does so at nobody's cost.
  const isAnyShort = followers.some(({ cutFrom, fit }) => cutFrom || isOverfull(fit));
  if (isAnyShort || upset.length > 0) return 'less for the others';
  if (wish.among || wish.around) return 'shared';
  return follows ? 'later' : 'room';
}

/** Where a plan that goes to the first bed does not do what the sign there says, or is over. */
function surprises(now: Sketched, name: string): string[] {
  const hand = handFrom(plan, now);
  const [to = bed] = now.beds;
  if (!hand) throw new Error(`${name} is not in hand`);
  const { proposal, ...landing } = landIn(hand.subject, to, null, now, 2027);
  const [sign, truth] = [promised(choiceOf(hand, now, to.id)), found({ proposal, ...landing })];
  const { crop, variety, wish, sowings } = proposal;
  const { frost, today: day } = now.growing;
  const isOver =
    sowings[0] &&
    isTooLate(
      { crop, variety, method: wish.method },
      sowings[0],
      frostUnderCover(frost, to.cover),
      day,
    );
  return [
    ...(sign === truth ? [] : [`${name}: ${sign}, but ${truth}`]),
    ...(isOver ? [`${name}: too late once it is there`] : []),
  ];
}

describe('a crop does what the sign on the bed says', () => {
  /** One after the other into the same bed, as somebody does who fills it. */
  const FILLING = ['leek', 'garlic', 'carrot', 'beetroot', 'lettuce-loose-leaf', 'kale'];
  const crops = builtInCatalogue.crops.filter(isForBeds);
  /** Hundreds of crops in several beds take a few seconds, and more on a busy machine. */
  const LONG_MS = 30_000;
  /** Every crop, also with repeat sowings, and every variety with a season of its own. */
  const wanted = crops.flatMap((crop) => [
    { crop, over: {}, name: crop.id },
    ...(crop.succession ? [{ crop, over: { succession: true }, name: `${crop.id} again` }] : []),
    ...crop.varieties
      .filter(({ methods }) => methods)
      .map(({ id }) => ({ crop, over: { varietyId: id }, name: `${crop.id} ${id}` })),
  ]);

  it.each(['2026-12-23', '2027-04-20', '2027-07-24'])(
    'for every crop, in a bed that is half full and in one that is full, on %s',
    (day) => {
      let now = sketched({ growing: library(day), beds: [bed] });
      const differ: string[] = [];
      const strays: string[] = [];
      for (const [n, next] of [...FILLING, undefined].entries()) {
        for (const { crop, over, name } of n === 3 || n === 6 ? wanted : []) {
          const hand = inHand(crop, now, over);
          const landing = landIn(hand.subject, bed, null, now, 2027);
          const [sign, truth] = [promised(choiceOf(hand, now)), found(landing)];
          if (sign !== truth) differ.push(`${name} after ${n}: ${sign}, but ${truth}`);
          // Out of the season that is sketched only when it is too late for that, which is said.
          const late = lateFor(hand, 2027, now.growing)?.season;
          if (landing.newSeason !== late) {
            strays.push(`${name} after ${n}: ${landing.newSeason}, not ${late ?? 2027}`);
          }
        }
        if (!next) break;
        const { subject } = inHand(known(next), now);
        now = put(landIn(subject, bed, null, now, 2027), now, day);
      }
      expect(differ).toEqual([]);
      expect(strays).toEqual([]);
    },
    LONG_MS,
  );

  it(
    'also for a plan, on time or late, and with repeat sowings',
    () => {
      const differ: string[] = [];
      for (const crop of crops) {
        const { days, plans } = plansFor(crop);
        for (const day of days) {
          for (const all of plans) {
            const now = sketched({ growing: library(day), all: [...inItsWay(day), ...all(day)] });
            const name = `${crop.id} on ${day}, ${all(day).length} sowings`;
            differ.push(...surprises(now, name));
            const hand = handFrom(plan, now) as Hand;
            const { newSeason } = landIn(hand.subject, bed, null, now, 2027);
            const late = lateFor(hand, 2027, now.growing)?.season;
            if (newSeason !== late) differ.push(`${name}: ${newSeason}, not ${late}`);
          }
        }
      }
      expect(differ).toEqual([]);
    },
    LONG_MS,
  );

  it('also for a plan that goes from under a cover to the open, and the other way', () => {
    // How late each of these can be started is another day under a cover.
    const ids = ['aubergine', 'lambs-lettuce', 'sweetcorn', 'broad-bean', 'chives', 'cornflower'];
    const ways = [
      ['polytunnel', 'open'],
      ['open', 'polytunnel'],
    ] as const;
    const differ = ways.flatMap(([from, to]) =>
      ids.flatMap((id) => {
        const { days, plans } = plansFor(known(id), from);
        const beds = [
          { ...bed, cover: to },
          { ...other, cover: from },
        ];
        return days.flatMap((day) =>
          plans.flatMap((all) => [
            ...surprises(
              sketched({ growing: library(day), beds, all: all(day) }),
              `${id} from ${from} on ${day}`,
            ),
          ]),
        );
      }),
    );
    expect(differ).toEqual([]);
  });

  /** Crops that are known to do well together, each of them with the other one there before it. */
  const PAIRS = GOOD_TOGETHER.flatMap(({ hosts, guests }) =>
    hosts.flatMap((host) =>
      guests.flatMap((guest) => [
        [host, guest],
        [guest, host],
      ]),
    ),
  ) as [string, string][];

  /** As many as the bed has room for, whatever two people eat. */
  const bedful = { amount: 'lots', plants: 999 } as const;

  it.each([
    ['2027-01-05', 38],
    ['2027-05-25', 23],
  ])(
    'also for a crop that comes to one that it does well with, on %s',
    (day, least) => {
      const empty = sketched({ growing: library(day), beds: [bed, other] });
      const full = new Map(
        PAIRS.map(([id]) => {
          const { subject } = inHand(known(id), empty, bedful);
          return [id, put(landIn(subject, bed, null, empty, 2027), empty, day)];
        }),
      );
      const differ: string[] = [];
      let shared = 0;
      for (const [there, next] of PAIRS) {
        const now = full.get(there) as Sketched;
        const name = `${next} to ${there}`;
        const hand = inHand(known(next), now);
        const landing = landIn(hand.subject, bed, null, now, 2027);
        const choice = choiceOf(hand, now);
        const [sign, truth] = [promised(choice), found(landing)];
        if (sign !== truth) differ.push(`${name}: ${sign}, but ${truth}`);
        // Where it does well, its tile has nothing to warn of once it is there.
        const flags = choice.suits === 'good' ? flagged(put(landing, now, day)) : {};
        const isNew = (id: string) => !(id in flagged(now));
        if (Object.keys(flags).some(isNew))
          differ.push(`${name}: good, but ${Object.values(flags)}`);
        if (truth === 'shared') shared++;
        // The same crop as a plan that comes from the other bed.
        const { all: [planned] = [] } = full.get(next) as Sketched;
        if (!planned) throw new Error(`${next} is not planned`);
        const row = { ...planned.row, id: 'plan', bedId: other.id };
        const grown = aGrown(day, planned.crop, row, { catalogue: builtInCatalogue });
        differ.push(...surprises({ ...now, all: [...now.all, grown] }, `${name} as a plan`));
      }
      expect(differ).toEqual([]);
      expect(shared).toBeGreaterThanOrEqual(least);
    },
    LONG_MS,
  );

  it(
    'also when a third crop is there with them, or is to have that ground next',
    () => {
      const day = '2027-01-05';
      const empty = sketched({ growing: library(day), beds: [bed] });
      const truths: string[] = [];
      const differ: string[] = [];
      const comeTo = (now: Sketched, id: string, over: Partial<GrowItem> = {}) => {
        const hand = inHand(known(id), now, over);
        const landing = landIn(hand.subject, bed, null, now, 2027);
        return { landing, sign: promised(choiceOf(hand, now)), truth: found(landing) };
      };
      const check = (now: Sketched, id: string) => {
        const { sign, truth } = comeTo(now, id);
        truths.push(truth);
        const names = now.all.map(({ crop }) => crop.id).join(' and ');
        if (sign !== truth) differ.push(`${id} to ${names}: ${sign}, but ${truth}`);
      };
      for (const [there, next] of PAIRS) {
        const { landing } = comeTo(empty, there, bedful);
        const now = put(landing, empty, day);
        const until = now.all[0]?.ground?.until;
        // Strawberries stay, so nothing has their ground next, and only borage does well there.
        if (until === null) continue;
        if (!until) throw new Error(`${there} is not in the bed`);
        const from = addDays(until, 3);
        const salad = startedFrom('lambs-lettuce', 'direct-sow', { from, to: addDays(from, 7) });
        const after = aGrown(
          day,
          known('lambs-lettuce'),
          { id: 'after', ...salad },
          { catalogue: builtInCatalogue },
        );
        check({ ...now, all: [...now.all, after] }, next);
        // Every other crop that does well with the same one.
        const second = comeTo(now, next);
        if (second.truth !== 'shared') continue;
        const both = put(second.landing, now, day);
        for (const [host, third] of PAIRS) {
          if (host === there && third !== next) check(both, third);
        }
      }
      expect(differ).toEqual([]);
      expect(truths.filter((truth) => truth === 'shared').length).toBeGreaterThan(20);
    },
    LONG_MS,
  );

  it('and stays in its season, although the bed would have more room for it a year later', () => {
    const day = '2026-12-23';
    let now = sketched({ growing: library(day), beds: [bed] });
    const signs: string[] = [];
    for (const id of ['leek', 'garlic', 'carrot', 'beetroot']) {
      const hand = inHand(known(id), now, { plants: 30 });
      const choice = choiceOf(hand, now);
      const landing = landIn(hand.subject, bed, null, now, 2027);
      signs.push(`${id}: ${choice.suits}, ${promised(choice)}`);
      expect(landing.newSeason).toBeUndefined();
      expect(landing.proposal.sowings[0]?.seasonYear).toBe(2027);
      now = put(landing, now, day);
    }
    expect(signs).toEqual([
      'leek: good, room',
      'garlic: good, room',
      'carrot: good, room',
      'beetroot: possible, little room',
    ]);
  });

  it('goes to the next season when it is too late, and that is known before it is put down', () => {
    const now = sketched({ growing: library('2027-07-24'), beds: [bed] });
    const hand = inHand(known('broad-bean'), now);
    expect(lateFor(hand, 2027, now.growing)).toEqual({ missed: 2027, season: 2028 });
    expect(landIn(hand.subject, bed, null, now, 2027).newSeason).toBe(2028);
    // A plan is for its own season, whichever one is on the screen.
    const plans = sketched({ all: [leeks({ seasonYear: 2028 })] });
    const planned = handFrom(plan, plans) as Hand;
    const { season } = lateFor(planned, 2027, plans.growing) ?? {};
    expect(landIn(planned.subject, other, null, plans, 2027).newSeason).toBe(season);
  });
});

describe('a plan that is moved', () => {
  const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;

  it('does not stand in its own way', () => {
    const now = sketched({ all: [leeks()] });
    const hand = handFrom(plan, now) as Hand;
    expect(choiceOf(hand, now)).toMatchObject({ room: 'free', suits: 'good' });
    expect(choiceOf(hand, now, 'other')).toMatchObject({ room: 'free', suits: 'good' });
    // It is in the way of any other crop.
    const curly = handFrom({ kind: 'crop', id: 'kale' }, now) as Hand;
    expect(choiceOf(curly, now).roomWords).toMatch(/leeks/);
    expect(choiceOf(curly, now).room).not.toBe('free');
  });

  it('asks for room for all of its plants, and says how many there is room for', () => {
    const stays = { bedId: 'other', plan: {}, actual: { plantOut: '2026-10-20' } };
    const now = sketched({
      all: [leeks({ plantCount: 80 }), aGrown(today, garlic, { ...stays, id: 'g', region: half })],
    });
    const hand = handFrom(plan, now) as Hand;
    const choice = choiceOf(hand, now, 'other');
    expect(choice).toMatchObject({ room: 'little', suits: 'possible' });
    const { fewer, proposal } = landIn(hand.subject, other, null, now, 2027);
    expect(fewer).toEqual({ fit: proposal.sowings[0]?.fit.count, of: 80 });
    expect(choice.roomWords).toBe(`Room for ${fewer?.fit} of the 80, beside the garlic.`);
    expect(landIn(hand.subject, bed, null, now, 2027).fewer).toBeUndefined();
  });
});

describe('a finger on a piece of ground that is free', () => {
  /** Kale until the winter in most of the bed, with 40 cm left at the end. */
  const most = { type: 'rect', x: 0, y: 0, w: 260, h: 120 } as const;

  it('means that piece, however small it is', () => {
    const early = aGrown(today, garlic, {
      id: 'garlic',
      plan: {},
      actual: { plantOut: '2026-10-20' },
      region: most,
    });
    const now = sketched({ all: [early] });
    const { subject } = inHand(kale, now);
    const there = landIn(subject, bed, { x: 325, y: 120 }, now, 2027);
    expect(there.proposal).toMatchObject({ space: 'little', follows: null });
    const [sowing] = there.proposal.sowings;
    expect(sowing?.region?.type === 'rect' && sowing.region.x).toBeGreaterThanOrEqual(260);
    // Anywhere else it waits for the garlic, as when nobody points at anything.
    for (const at of [null, { x: 100, y: 120 }]) {
      const { proposal } = landIn(subject, bed, at, now, 2027);
      expect(proposal.space).toBe('enough');
      expect(proposal.follows?.neighbours).toMatchObject([{ id: 'garlic' }]);
    }
  });
});
