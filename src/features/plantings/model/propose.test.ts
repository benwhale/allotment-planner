import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { climate, cropNamed } from '@/domain/forecast/test-season';
import { firstStage, nextStart } from '@/domain/schedule';
import {
  firstEarlyPotato,
  frost,
  garlic,
  leek,
  lettuce,
  phacelia,
  rhubarb,
  runnerBean,
  tomato,
} from '@/domain/schedule/test-crops';
import type { Crop, DateWindow, Pin, Rect, Shape } from '@/domain/types';
import { warmthOf } from '@/domain/weather';
import {
  allSowings,
  daysApart,
  guessStarted,
  heldUpBy,
  type Neighbour,
  type Place,
  type Proposal,
  pickingEnds,
  plantsIn,
  propose,
  type Started,
  startedMethod,
  startedToday,
  usualRepeat,
  usualWish,
  type Wish,
  weeklyOf,
} from './propose';

const bed = { shape: { type: 'rect', x: 40, y: 60, w: 300, h: 120 } } as const;
const place = (over: Partial<Place> = {}): Place => ({
  bed,
  neighbours: [],
  frost,
  today: '2027-01-05',
  ...over,
});
const there = (over: Partial<Neighbour> = {}): Neighbour => ({
  id: 'a',
  noun: 'winter leeks',
  from: null,
  until: '2027-04-20',
  soonest: null,
  ...over,
});
const proposed = (crop: Crop, at: Place, wish: Partial<Wish> = {}): Proposal =>
  propose(
    { crop, variety: undefined },
    { ...usualWish({ crop, variety: undefined }, at, wish), ...wish },
    at,
  );
const regions = ({ sowings }: Proposal) => sowings.map((s) => s.region);
/** One of the varieties that have a season of their own. */
function ofLibrary(cropId: string, varietyId: string) {
  const crop = builtInCatalogue.crop(cropId);
  const variety = builtInCatalogue.variety(cropId, varietyId);
  if (!crop || !variety) throw new Error(varietyId);
  return { crop, variety };
}

describe('what is proposed for a crop and an empty bed', () => {
  it('fills the bed with the right number of leeks, and dates the whole chain', () => {
    const p = proposed(leek, place());
    expect(p.sowings).toHaveLength(1);
    // Rows 30 cm apart along 3 m, with a leek every 15 cm: 4 rows of 20.
    expect(p.sowings[0]).toMatchObject({ region: undefined, fit: { count: 80, rows: 4 } });
    expect(p.sowings[0]?.plan).toMatchObject({
      sowIndoors: { from: '2027-02-13', to: '2027-02-27' },
      plantOut: { from: '2027-05-29' },
    });
    expect(p.sowings[0]?.pinned).toEqual([]);
    expect(p).toMatchObject({ follows: null, shares: [], holdDays: 0 });
  });

  it('gives crops that are sown little and often a part of the bed', () => {
    const p = proposed(lettuce, place());
    const [region] = regions(p);
    expect(region).toMatchObject({ type: 'rect', x: 0, y: 0, h: 120 });
    expect((region as { w: number }).w).toBeLessThanOrEqual(90);
    expect(plantsIn(p)).toBeGreaterThanOrEqual(10);
  });

  it('scatters a green manure over the whole bed', () => {
    const p = proposed(phacelia, place({ today: '2027-04-01' }));
    expect(p.sowings[0]).toMatchObject({ region: undefined, fit: { pattern: 'scatter' } });
  });

  it('plants what stays for good', () => {
    const p = proposed(rhubarb, place());
    expect(p.sowings[0]).toMatchObject({ until: null });
  });

  it('uses the variety’s own spacing', () => {
    const variety = {
      id: 'mini',
      name: 'Mini',
      overrides: { spacing: { inRowCm: 10, betweenRowCm: 20 } },
    };
    const crop = { ...leek, varieties: [variety] };
    const wish = usualWish({ crop, variety }, place());
    expect(plantsIn(propose({ crop, variety }, wish, place()))).toBe(180);
  });

  it('fills a bed that is not a rectangle', () => {
    const shape: Shape = {
      type: 'polygon',
      points: [
        [0, 0],
        [400, 0],
        [400, 120],
        [120, 120],
        [120, 300],
        [0, 300],
      ],
    };
    const p = proposed(leek, place({ bed: { shape } }));
    expect(regions(p)).toEqual([undefined]);
    // More than the largest upright rectangle in it would hold.
    expect(plantsIn(p)).toBeGreaterThan(106);
  });
});

describe('a bed with something in it', () => {
  it('uses the ground beside it', () => {
    const half = { type: 'rect', x: 0, y: 0, w: 150, h: 120 } as const;
    const p = proposed(tomato, place({ neighbours: [there({ region: half, until: null })] }));
    expect(regions(p)).toEqual([{ type: 'rect', x: 150, y: 0, w: 150, h: 120 }]);
    expect(p).toMatchObject({ follows: null, shares: [] });
  });

  it('waits for the crop that is there, and has plants ready for the day', () => {
    const potatoes = there({
      noun: 'first early potatoes',
      from: '2027-03-25',
      until: '2027-07-10',
      soonest: '2027-07-01',
    });
    const p = proposed(leek, place({ neighbours: [potatoes] }));
    expect(p.follows).toMatchObject({ by: '2027-07-10', isHurried: false });
    expect(p.follows?.neighbours.map((n) => n.noun)).toEqual(['first early potatoes']);
    const [s] = p.sowings;
    expect(s?.plan.plantOut?.from).toBe('2027-07-10');
    // Sown so as to be about ten weeks old by then, not in February.
    expect(s?.plan.sowIndoors?.from).toBe('2027-05-01');
    // The date goes by the ground, so it is kept.
    expect(s?.pinned).toMatchObject([{ stage: 'plantOut' }]);
    expect(p.shares).toEqual([]);
    expect(plantsIn(p)).toBe(80);
  });

  it('does not tie planting out to the ground when that is free in good time', () => {
    const p = proposed(tomato, place({ neighbours: [there({ until: '2027-06-02' })] }));
    expect(p.follows).not.toBeNull();
    const early = proposed(tomato, place({ neighbours: [there({ until: '2027-04-20' })] }));
    // Tomatoes would not have gone out before the frosts were over anyway.
    expect(early).toMatchObject({ follows: null });
    expect(early.sowings[0]?.pinned).toEqual([]);
  });

  it('does not tie next year’s plants to the day that the ground came free this summer', () => {
    const p = proposed(tomato, place({ neighbours: [there({ until: '2027-08-20' })] }));
    expect(p.follows).toMatchObject({ by: '2027-08-20', isHurried: false });
    const [s] = p.sowings;
    expect(s?.plan.plantOut?.from).toMatch(/^2028-0[56]/);
    expect(s?.pinned).toEqual([]);
  });

  it('asks for a crop to make way sooner when waiting would leave it too late', () => {
    const kale = there({ noun: 'kale', until: '2027-07-20', soonest: '2027-05-10' });
    const p = proposed(tomato, place({ neighbours: [kale] }));
    expect(p.follows).toMatchObject({ isHurried: true });
    expect((p.follows?.by ?? '') < '2027-07-20').toBe(true);
    // With the kale gone by then, they do not share the ground.
    expect(p.shares).toEqual([]);
    // It is the frost that they wait for, and not the kale.
    expect(p.sowings[0]?.pinned).toEqual([]);
  });

  it('says what it would share the ground with when there is no other room', () => {
    const fruit = there({ noun: 'strawberries', until: null });
    const p = proposed(leek, place({ neighbours: [fruit] }));
    expect(p.shares.map((n) => n.noun)).toEqual(['strawberries']);
    expect(p.room).toBeNull();
    expect(plantsIn(p)).toBe(80);
  });

  it('plants no more than were asked for in a bed that is full', () => {
    const full = place({ neighbours: [there({ noun: 'strawberries', until: null })] });
    const some = proposed(leek, full, { amount: { plants: 24 } });
    expect(some).toMatchObject({ mostPlants: 80, room: null });
    expect(plantsIn(some)).toBe(24);
    expect(regions(some)[0]).toMatchObject({ x: 0, y: 0, h: 120, w: 90 });
    const half = plantsIn(proposed(leek, full, { amount: { share: 0.5 } }));
    expect(half).toBeGreaterThanOrEqual(40);
    expect(half).toBeLessThanOrEqual(48);
  });
});

describe('what the user can change', () => {
  it('takes the number of plants, on no more ground than they need', () => {
    const p = proposed(leek, place(), { amount: { plants: 24 } });
    expect(plantsIn(p)).toBe(24);
    expect(regions(p)[0]).toMatchObject({ x: 0, y: 0, h: 120, w: 90 });
  });

  it('plants what fits when more were asked for, and says how many that is', () => {
    const p = proposed(leek, place(), { amount: { plants: 500 } });
    expect(plantsIn(p)).toBe(80);
    expect(p.mostPlants).toBe(80);
    const beside = there({ region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 }, until: null });
    const half = proposed(leek, place({ neighbours: [beside] }), { amount: { plants: 500 } });
    expect(half).toMatchObject({ mostPlants: 40, sowings: [{ fit: { count: 40 } }] });
  });

  it('takes any number up to that', () => {
    for (const at of [place(), place({ neighbours: [there({ until: null })] })]) {
      const counts = [1, 2, 3, 4, 5, 6].map((plants) =>
        plantsIn(proposed(tomato, at, { amount: { plants } })),
      );
      expect(counts).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('takes half of the free ground', () => {
    const p = proposed(leek, place(), { amount: { share: 0.5 } });
    expect(plantsIn(p)).toBeGreaterThanOrEqual(40);
    expect(plantsIn(p)).toBeLessThanOrEqual(48);
  });

  it('goes to the end of the free ground that was pointed at', () => {
    const half = { amount: { share: 0.5 } } as const;
    const [region] = regions(proposed(leek, place(), half));
    const { w } = region as Rect;
    expect(region).toMatchObject({ x: 0, w });
    const near = (x: number, over: Partial<Wish> = {}, at = place()) =>
      regions(proposed(leek, at, { ...half, near: { x, y: 60 }, ...over })) as Rect[];
    expect(near(20)).toEqual([region]);
    expect(near(280)).toEqual([{ ...region, x: 300 - w }]);
    // Up to what stands at that end already.
    const beside = there({ region: { type: 'rect', x: 200, y: 0, w: 100, h: 120 }, until: null });
    const [last] = near(180, {}, place({ neighbours: [beside] }));
    expect(last && [last.x > 0, last.x + last.w]).toEqual([true, 200]);
  });

  it('keeps repeat sowings side by side at that end', () => {
    const wish = { repeat: { everyDays: 14, times: 3 }, near: { x: 290, y: 10 } };
    const [first, second, third] = regions(proposed(lettuce, place(), wish)) as Rect[];
    expect(first && second && third && [second.x - first.x, third.x - second.x]).toEqual([
      first?.w,
      first?.w,
    ]);
    expect(third && third.x + third.w).toBe(300);
  });

  it('turns the rows', () => {
    const [along, across] = [false, true].map(
      (isTurned) => proposed(leek, place(), { isTurned }).sowings[0]?.fit,
    );
    expect(along).toMatchObject({ rowDirectionDeg: 0, rows: 4 });
    expect(across).toMatchObject({ rowDirectionDeg: 90, rows: 10 });
  });

  it('fits the plants to a drawn region, wherever it is', () => {
    const region: Shape = { type: 'rect', x: 200, y: 30, w: 100, h: 90 };
    const taken = there({ region: { type: 'rect', x: 250, y: 0, w: 50, h: 120 }, until: null });
    const p = proposed(leek, place({ neighbours: [taken] }), { amount: { region } });
    expect(regions(p)).toEqual([region]);
    expect(plantsIn(p)).toBe(18);
    expect(p.shares.map((n) => n.id)).toEqual(['a']);
  });

  it('sows from a chosen day', () => {
    const p = proposed(leek, place(), { start: { from: '2027-03-20', to: '2027-03-20' } });
    expect(p.sowings[0]?.plan.sowIndoors).toEqual({ from: '2027-03-20', to: '2027-03-26' });
  });

  it('sows some time in a chosen month, or in what is left of it, in the way that suits it', () => {
    const april = { from: '2027-04-01', to: '2027-04-30' };
    const [ahead, begun] = ['2027-01-05', '2027-04-21'].map((today) => {
      const p = proposed(leek, place({ today }), { start: april });
      return p.sowings[0]?.plan[firstStage(p.wish.method)];
    });
    expect(ahead).toEqual(april);
    expect(begun).toEqual({ from: '2027-04-21', to: '2027-04-30' });
    const way = (start: DateWindow) => proposed(garlic, place(), { start }).wish.method.id;
    expect(way({ from: '2027-02-01', to: '2027-02-28' })).toBe('sets');
    expect(way({ from: '2027-10-01', to: '2027-10-31' })).toBe('autumn-sets');
  });

  it('waits for the season that a crop is wanted for', () => {
    const p = proposed(leek, place(), { season: 2028 });
    expect(p.sowings[0]?.plan.sowIndoors?.from).toBe('2028-02-14');
    // Also when the ground comes free long before that.
    const potatoes = there({ until: '2027-07-10' });
    const after = proposed(leek, place({ neighbours: [potatoes] }), { season: 2028 });
    expect(after.sowings[0]?.plan.sowIndoors?.from).toBe('2028-02-14');
    expect(after.follows).toBeNull();
  });

  it('takes a crop that is growing already', () => {
    const at = place({ today: '2026-12-24' });
    const [s] = proposed(leek, at, { started: { as: 'planted', date: '2026-07-04' } }).sowings;
    expect(s?.actual).toEqual({ plantOut: '2026-07-04' });
    expect(s?.plan.plantOut).toEqual({ from: '2026-07-04', to: '2026-07-04' });
    expect(s?.plan.sowIndoors?.from).toBe('2026-04-25');
    expect(s).toMatchObject({ from: '2026-07-04' });
    expect(s?.until && s.until > '2026-12-24').toBe(true);
  });

  it('counts a crop sown where it grows from the day it was sown', () => {
    const at = place({ today: '2027-08-01' });
    const [s] = proposed(runnerBean, at, { started: { as: 'sown', date: '2027-06-01' } }).sowings;
    expect(s).toMatchObject({ actual: { sowDirect: '2027-06-01' }, from: '2027-06-01' });
  });

  it('keeps the ground for plants that are only sown so far', () => {
    const at = place({ today: '2027-04-20' });
    const p = proposed(tomato, at, { started: { as: 'sown', date: '2027-03-20' } });
    const [s] = p.sowings;
    expect(s?.actual).toEqual({ sowIndoors: '2027-03-20' });
    expect(s?.from).toBe(s?.plan.plantOut?.from);
    expect(s && s.from > '2027-05-01').toBe(true);
  });
});

describe('what holds it up', () => {
  const beans: Crop = {
    ...runnerBean,
    height: { cm: 240, needsSupport: true },
    supports: ['double-row', 'wigwam', 'net'],
  };
  const inBed = (wish: Partial<Wish> = {}) => proposed(beans, place(), wish);
  const size = (p: Proposal) => (regions(p)[0] as Rect).w;

  it('is the usual one until another is picked, and has the plants stand its own way', () => {
    expect(inBed()).toMatchObject({
      support: 'double-row',
      sowings: [{ fit: { count: 30, rows: 2, pattern: 'rows' } }],
    });
    expect(inBed({ support: 'wigwam' })).toMatchObject({
      support: 'wigwam',
      sowings: [{ fit: { count: 18, rows: 2, pattern: 'rings' } }],
    });
    expect(inBed({ support: 'none' })).toMatchObject({ support: 'none' });
    expect(proposed(leek, place()).support).toBe('none');
  });

  it('goes with the variety', () => {
    const variety = {
      id: 'bush',
      name: 'Bush',
      overrides: { height: { cm: 45, needsSupport: false } },
    };
    const crop = { ...beans, varieties: [variety] };
    const wish = usualWish({ crop, variety }, place());
    expect(propose({ crop, variety }, wish, place()).support).toBe('none');
    expect(propose({ crop, variety }, { ...wish, support: 'net' }, place()).support).toBe('net');
  });

  it('settles how much ground a number of plants takes', () => {
    const nine = { amount: { plants: 9 } };
    const [rows, ring] = [inBed(nine), inBed({ ...nine, support: 'wigwam' })];
    expect([rows, ring].map(plantsIn)).toEqual([9, 9]);
    expect(size(rows)).toBe(100);
    expect(size(ring)).toBeGreaterThan(100);
    expect(size(ring)).toBeLessThan(130);
  });

  it('gives a plan that gets another one the ground that its plants need then', () => {
    const [sowing] = inBed({ amount: { plants: 9 } }).sowings;
    const spot = { region: sowing?.region, plantCount: 9 };
    const stays = inBed({ support: 'wigwam', amount: { spots: [spot] } });
    // In the ground of its rows there is less room round a wigwam.
    expect(stays.sowings[0]?.fit).toMatchObject({ count: 9, capacity: 8 });
    const own = heldUpBy('wigwam', stays, { shape: bed.shape });
    expect(own).toEqual({ support: 'wigwam', amount: { plants: 9 }, isTurned: false });
    const moved = inBed(own);
    expect(moved.sowings[0]?.fit).toMatchObject({ count: 9, capacity: 9 });
  });
});

describe('a plan that is changed', () => {
  const kept = (crop: Crop, wish: Partial<Wish> = {}) =>
    proposed(crop, place(), wish).sowings.map(({ plan, pinned }) => ({ plan, pinned }));

  it('keeps its dates and its place, whatever is best by now', () => {
    const start = { from: '2027-04-01', to: '2027-04-30' };
    const region: Shape = { type: 'rect', x: 100, y: 0, w: 60, h: 120 };
    const wish = { kept: kept(leek, { start }), amount: { spots: [{ region, plantCount: 12 }] } };
    const p = proposed(leek, place({ today: '2027-02-20' }), wish);
    expect(p.sowings).toHaveLength(1);
    expect(p.sowings[0]).toMatchObject({ region, fit: { count: 12 }, plan: wish.kept[0]?.plan });
    // There is room for more than that in the rest of the bed.
    expect(p.mostPlants).toBe(80);
  });

  it('keeps a day that was set, and moves what follows from the bed’s own frost dates', () => {
    const [dates] = kept(leek);
    const plantOut = { from: '2027-07-20', to: '2027-07-27' };
    const pinned: Pin[] = [{ stage: 'plantOut', sooner: 0, start: dates?.plan.sowIndoors?.from }];
    const set = [{ plan: { ...dates?.plan, plantOut }, pinned }];
    const [sowing] = proposed(leek, place(), { kept: set }).sowings;
    expect(sowing).toMatchObject({ pinned, plan: { plantOut } });
    // Under cover the last frost comes sooner, so the same seedlings can go out sooner.
    const under = place({ frost: { ...frost, lastGrassSafe: '2027-04-10' } });
    const [open, covered] = [place(), under].map(
      (at) => proposed(leek, at, { kept: kept(leek) }).sowings[0]?.plan,
    );
    expect(covered?.sowIndoors).toEqual(open?.sowIndoors);
    expect((covered?.plantOut?.from ?? '') < (open?.plantOut?.from ?? '')).toBe(true);
  });

  it('goes before the time that it was wanted at, until it is given up for that', () => {
    const start = { from: '2027-03-20', to: '2027-03-20' };
    const [dates] = kept(leek);
    const { sowings } = proposed(leek, place(), { kept: kept(leek), start });
    expect(sowings[0]?.plan.sowIndoors).toEqual(dates?.plan.sowIndoors);
    const p = proposed(leek, place(), { start });
    expect(p.sowings[0]?.plan.sowIndoors).toEqual({ from: '2027-03-20', to: '2027-03-26' });
  });

  it('keeps the dates of its repeat sowings, and adds or leaves out the last', () => {
    const repeat = { everyDays: 14, times: 3 };
    const dates = kept(lettuce, { repeat });
    // One of them was moved by hand.
    dates[1] = { plan: { sowDirect: { from: '2027-04-12', to: '2027-04-18' } }, pinned: [] };
    const starts = (times: number) =>
      proposed(lettuce, place(), { kept: dates, repeat: { ...repeat, times } }).sowings.map(
        ({ plan }) => plan.sowDirect?.from,
      );
    expect(starts(3)).toEqual(['2027-03-27', '2027-04-12', '2027-04-24']);
    expect(starts(2)).toEqual(['2027-03-27', '2027-04-12']);
    expect(starts(4)).toEqual(['2027-03-27', '2027-04-12', '2027-04-24', '2027-05-08']);
  });

  it('sows again after as many days as it is asked to, from the first on', () => {
    const dates = kept(lettuce, { repeat: { everyDays: 24, times: 3 } });
    const starts = (everyDays: number, times: number) =>
      proposed(lettuce, place(), { kept: dates, repeat: { everyDays, times } }).sowings.map(
        ({ plan }) => plan.sowDirect?.from,
      );
    const [first, second, third] = ['2027-03-27', '2027-04-20', '2027-05-14'];
    expect(starts(24, 3)).toEqual([first, second, third]);
    expect(starts(14, 3)).toEqual([first, '2027-04-10', '2027-04-24']);
    // One more comes after the others, and not between them.
    expect(starts(14, 5).at(-1)).toBe('2027-05-22');
    expect(starts(14, 5)).toEqual([...starts(14, 5)].sort());
    expect(starts(24, 4)).toEqual([first, second, third, '2027-06-07']);
  });

  it('finds its sowings new places when there are more of them', () => {
    const repeat = { everyDays: 14, times: 3 };
    const three = proposed(lettuce, place(), { repeat, amount: { plants: 6 } });
    const spots = three.sowings.map(({ region, fit }) => ({ region, plantCount: fit.count }));
    const again = (times: number) =>
      proposed(lettuce, place(), { repeat: { ...repeat, times }, amount: { spots } });
    expect(regions(again(3))).toEqual(regions(three));
    expect(again(4).sowings.map(({ fit }) => fit.count)).toEqual([6, 6, 6, 6]);
  });
});

describe('a crop that is growing already', () => {
  const started = (as: Started['as'], date: string): Started => ({ as, date });
  const way = (crop: Crop, as: Started['as'], date: string) =>
    startedMethod({ crop, variety: undefined }, started(as, date), frost).id;
  const guess = (crop: Crop, today: string, as?: Started['as']) =>
    guessStarted({ crop, variety: undefined }, { frost, today }, as);

  it('was started in the way that suits the day', () => {
    // On both sides of the new year, and a little out of season.
    expect(way(garlic, 'planted', '2026-11-10')).toBe('autumn-sets');
    expect(way(garlic, 'planted', '2027-01-03')).toBe('autumn-sets');
    expect(way(garlic, 'planted', '2027-01-20')).toBe('sets');
    expect(way(garlic, 'planted', '2027-02-20')).toBe('sets');
    expect(way(leek, 'planted', '2027-07-04')).toBe('indoor-sow');
    expect(way(leek, 'sown', '2027-02-20')).toBe('indoor-sow');
  });

  it('was sown or planted today, whichever it is the time for', () => {
    const as = (crop: Crop, today: string) =>
      startedToday({ crop, variety: undefined }, { frost, today });
    expect(as(leek, '2027-07-04')).toEqual({ as: 'planted', date: '2027-07-04' });
    expect(as(leek, '2027-02-20')).toEqual({ as: 'sown', date: '2027-02-20' });
    // What the list says to do now is what was done.
    const calabrese = builtInCatalogue.crop('calabrese') as Crop;
    const at = { frost, today: '2027-07-14' };
    const { method } = nextStart({ crop: calabrese, variety: undefined }, frost, at.today);
    expect(as(calabrese, at.today).as).toBe(firstStage(method) === 'plantOut' ? 'planted' : 'sown');
    // Garlic only comes as cloves.
    expect(as(garlic, '2027-04-30').as).toBe('planted');
  });

  it('is more likely to be in this bed than in pots when it was sown', () => {
    const potsFirst: Crop = { ...lettuce, methods: lettuce.methods.toReversed() };
    expect(way(potsFirst, 'sown', '2027-05-10')).toBe('direct-sow');
    expect(way(potsFirst, 'planted', '2027-05-10')).toBe('indoor-sow');
  });

  it('was started in a way that suits its variety, unless the day says otherwise', () => {
    const wayOf = (cropId: string, varietyId: string, as: Started['as'], date: string) =>
      startedMethod(ofLibrary(cropId, varietyId), started(as, date), frost).id;
    // Onions that nobody sells as sets were raised from seed.
    expect(wayOf('onion', 'ailsa-craig', 'planted', '2027-03-25')).toBe('indoor-sow');
    expect(wayOf('onion', 'centurion', 'planted', '2027-03-25')).toBe('sets');
    expect(wayOf('broad-bean', 'witkiem-manita', 'sown', '2026-11-10')).toBe('autumn-direct-sow');
  });

  it('is guessed to be from the season that its variety is meant for', () => {
    const guessOf = (varietyId: string, today: string) =>
      guessStarted(ofLibrary('broad-bean', varietyId), { frost, today });
    expect(guessOf('aquadulce-claudia', '2027-05-01').date).toMatch(/^2026-11/);
    expect(guessOf('witkiem-manita', '2027-05-01').date).toMatch(/^2027-0[34]/);
    // Nothing that was sown in spring would still be there.
    expect(guessOf('witkiem-manita', '2026-12-24').date).toMatch(/^2026-11/);
  });

  it('is ready when that way of growing says so', () => {
    const at = place({ today: '2026-12-24' });
    const [s] = proposed(garlic, at, { started: started('planted', '2026-11-10') }).sowings;
    expect(s?.harvest?.from).toMatch(/^2027-06/);
    expect(s?.seasonYear).toBe(2027);
  });

  it('is guessed to be from the last season that it could still be there from', () => {
    expect(guess(garlic, '2026-12-24')).toEqual(started('planted', '2026-11-14'));
    expect(guess(garlic, '2027-07-01')).toEqual(started('planted', '2026-11-14'));
    expect(guess(runnerBean, '2027-08-01')).toEqual(started('sown', '2027-06-01'));
    // In the middle of the season it was just done.
    expect(guess(runnerBean, '2027-05-20')).toEqual(started('sown', '2027-05-20'));
  });

  it('is guessed to be in pots when it cannot be out yet', () => {
    expect(guess(tomato, '2027-05-01')).toMatchObject({ as: 'sown' });
    expect(guess(tomato, '2027-05-01').date).toMatch(/^2027-0[34]/);
    expect(guess(tomato, '2027-07-01')).toMatchObject({ as: 'planted' });
  });

  it('is guessed again when the user says how far it has got', () => {
    expect(guess(leek, '2027-07-20')).toMatchObject({ as: 'planted' });
    const sown = guess(leek, '2027-07-20', 'sown');
    expect(sown).toMatchObject({ as: 'sown' });
    expect(sown.date < '2027-05-01').toBe(true);
  });

  it('is old enough to pick when it comes back every year', () => {
    const { as, date } = guess(rhubarb, '2026-12-24');
    expect(as).toBe('planted');
    const p = proposed(rhubarb, place({ today: '2026-12-24' }), { started: started(as, date) });
    expect(p.sowings[0]?.plan.firstHarvest?.from.slice(0, 4)).toBe('2026');
    // What there is to look forward to is the next season.
    expect(p.sowings[0]?.harvest).toEqual({ from: '2027-04-01', to: '2027-07-15' });
  });

  it('is there for ever when it was planted long ago', () => {
    const at = place({ today: '2026-12-24' });
    const p = proposed(rhubarb, at, { started: started('planted', '2016-03-10') });
    expect(p.sowings[0]).toMatchObject({
      until: null,
      harvest: { from: '2027-04-01', to: '2027-07-15' },
    });
  });
});

describe('repeat sowings', () => {
  const four = (over: Partial<Wish> = {}, at = place()) =>
    proposed(lettuce, at, { repeat: { everyDays: 21, times: 4 }, ...over });

  it('shares the bed between them, side by side', () => {
    const p = four();
    expect(p.sowings).toHaveLength(4);
    expect(regions(p).map((r) => (r as { x: number }).x)).toEqual([0, 75, 150, 225]);
    const ends = regions(p).map((r) => (r as { x: number; w: number }).x + (r as { w: number }).w);
    expect(Math.max(...ends)).toBeLessThanOrEqual(300);
    const starts = p.sowings.map((s) => s.plan.sowDirect?.from);
    expect(starts).toEqual(['2027-03-27', '2027-04-17', '2027-05-08', '2027-05-29']);
  });

  it('gives each as many plants as were asked for', () => {
    const p = four({ amount: { plants: 6 } });
    expect(p.sowings.map((s) => s.fit.count)).toEqual([6, 6, 6, 6]);
  });

  it('shares out a region that was drawn', () => {
    const p = four({ amount: { region: { type: 'rect', x: 100, y: 0, w: 200, h: 120 } } });
    const all = regions(p) as { x: number; w: number }[];
    expect(all[0]).toMatchObject({ x: 100 });
    expect(all.every((r) => r.x >= 100 && r.x + r.w <= 300)).toBe(true);
  });

  it('says how many plants there is room for in each', () => {
    const p = four({ amount: { plants: 500 } });
    expect(p.sowings.map((s) => s.fit.count)).toEqual(Array(4).fill(p.mostPlants));
    expect(four().mostPlants).toBe(p.mostPlants);
    expect(p.mostPlants).toBeLessThan(proposed(lettuce, place()).mostPlants);
  });

  it('stops when the season does, and says how many there is time for', () => {
    const late = place({ today: '2027-07-01' });
    const p = four({}, late);
    expect(p.sowings.length).toBeLessThan(4);
    expect(allSowings(p, { frost })).toHaveLength(p.sowings.length);
    expect(allSowings(four(), { frost }).length).toBeGreaterThan(4);
  });

  describe('where the warmth of the plot is known', () => {
    const heads = cropNamed('lettuce-hearting');
    const at = place({ warmth: warmthOf([], climate, '2027-01-05') });
    const start = { from: '2027-04-05', to: '2027-04-05' };
    const method = heads.methods.find(({ id }) => id === 'direct-sow');
    const series = (over: Partial<Wish> = {}, there = at) =>
      proposed(heads, there, { method, start, repeat: { everyDays: 14, times: 4 }, ...over });
    const starts = (p: Proposal) => p.sowings.map(({ plan }) => plan.sowDirect?.from);
    const keptOf = (p: Proposal) => p.sowings.map(({ plan, pinned }) => ({ plan, pinned }));

    it('spaces the pickings and not the sowings', () => {
      const p = series();
      expect(starts(p)[0]).toBe('2027-04-05');
      expect(starts(p)).not.toEqual(starts(series({}, place())));
      expect(daysApart(p.sowings, p.wish.method)).toBe(14);
    });

    it('keeps the dates of a plan, and spaces them anew when that is asked for', () => {
      const kept = keptOf(series());
      const again = series({ kept, start: undefined });
      expect(keptOf(again)).toEqual(kept);
      const closer = series({ kept, start: undefined, repeat: { everyDays: 10, times: 4 } });
      expect(starts(closer)[0]).toBe('2027-04-05');
      expect(daysApart(closer.sowings, closer.wish.method)).toBe(10);
    });

    it('goes on by days with a plan that was made by days', () => {
      const kept = keptOf(series({}, place()));
      const more = series({ kept, start: undefined, repeat: { everyDays: 14, times: 5 } });
      expect(starts(more).slice(0, 4)).toEqual(kept.map(({ plan }) => plan.sowDirect?.from));
      expect(starts(more)[4]).toBe('2027-05-31');
    });

    it('goes on from the last of them while nobody knows the warmth, as far apart', () => {
      const kept = keptOf(series({ start: { from: '2027-03-27', to: '2027-03-27' } }));
      const more = { kept, start: undefined, repeat: { everyDays: 14, times: 6 } };
      for (const there of [at, place()]) {
        const p = series(more, there);
        expect(p.sowings).toHaveLength(6);
        expect(keptOf(p).slice(0, 4)).toEqual(kept);
        expect(starts(p)).toEqual([...starts(p)].sort());
        expect(new Set(starts(p)).size).toBe(6);
        expect(daysApart(p.sowings, p.wish.method)).toBe(14);
        expect(
          allSowings(p, there)
            .slice(0, 6)
            .map(({ plan }) => plan),
        ).toEqual(p.sowings.map(({ plan }) => plan));
      }
    });

    it('says until which month there is something to pick', () => {
      const all = allSowings(series(), at);
      const ends = pickingEnds(all);
      expect(ends.map(({ month }) => month)).toEqual([...ends.map(({ month }) => month)].sort());
      expect(ends.at(-1)?.times).toBe(all.length);
    });
  });

  it('knows how many plants it takes for so many a week', () => {
    const weekly = weeklyOf(cropNamed('lettuce-hearting'), { everyDays: 14, times: 4 });
    expect(weekly?.unit).toBe('heads');
    expect(weekly?.plants(2)).toBe(4);
    for (const everyDays of [7, 10, 14, 24]) {
      const { plants, from } = weeklyOf(cropNamed('kohlrabi'), { everyDays, times: 4 }) ?? {};
      for (const n of [1, 2, 3, 5, 8]) expect(from?.(plants?.(n) ?? 0)).toBe(n);
    }
    expect(weeklyOf(cropNamed('pea'), { everyDays: 14, times: 4 })).toBeNull();
    expect(weeklyOf(cropNamed('outdoor-cucumber'), { everyDays: 14, times: 4 })).toBeNull();
  });

  it('suggests how often from the crop', () => {
    expect(usualRepeat(lettuce)).toEqual({ everyDays: 14, times: 4 });
    expect(usualRepeat(firstEarlyPotato)).toEqual({ everyDays: 21, times: 4 });
  });
});
