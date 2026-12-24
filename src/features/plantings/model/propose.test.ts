import { describe, expect, it } from 'vitest';
import {
  aCrop,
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
import type { Crop, Shape } from '@/domain/types';
import {
  mostTimes,
  type Neighbour,
  type Place,
  type Proposal,
  plantsIn,
  propose,
  usualMethod,
  usualRepeat,
  usualWish,
  type Wish,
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
    { ...usualWish({ crop, variety: undefined }, at), ...wish },
    at,
  );
const regions = ({ sowings }: Proposal) => sowings.map((s) => s.region);
const methodId = (crop: Crop, today: string) =>
  usualMethod({ crop, variety: undefined }, { frost, today }).id;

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

describe('the way of growing it', () => {
  it('is the one that the library puts first', () => {
    expect(methodId(leek, '2027-01-05')).toBe('indoor-sow');
    expect(methodId(lettuce, '2027-01-05')).toBe('direct-sow');
  });

  it('is another when that can start now and the first cannot', () => {
    const crop = aCrop({
      ...leek,
      methods: [
        ...leek.methods,
        {
          id: 'plants',
          label: 'Buy plants',
          anchor: 'last-frost',
          sowWeeks: [0, 9],
          frostShift: 'with-frost',
        },
      ],
    });
    expect(methodId(crop, '2027-06-10')).toBe('plants');
    expect(methodId(crop, '2027-01-05')).toBe('indoor-sow');
  });

  it('is never one that would take another year', () => {
    // Spring planting is over in July, and cloves go in again in October.
    expect(methodId(garlic, '2027-07-10')).toMatch(/^autumn/);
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

  it('asks for a crop to make way sooner when waiting would leave it too late', () => {
    const kale = there({ noun: 'kale', until: '2027-07-20', soonest: '2027-05-10' });
    const p = proposed(tomato, place({ neighbours: [kale] }));
    expect(p.follows).toMatchObject({ isHurried: true });
    expect((p.follows?.by ?? '') < '2027-07-20').toBe(true);
    // With the kale gone by then, they do not share the ground.
    expect(p.shares).toEqual([]);
  });

  it('says what it would share the ground with when there is no other room', () => {
    const fruit = there({ noun: 'strawberries', until: null });
    const p = proposed(leek, place({ neighbours: [fruit] }));
    expect(p.shares.map((n) => n.noun)).toEqual(['strawberries']);
    expect(p.room).toBeNull();
    expect(plantsIn(p)).toBe(80);
  });
});

describe('what the user can change', () => {
  it('takes the number of plants, on no more ground than they need', () => {
    const p = proposed(leek, place(), { amount: { plants: 24 } });
    expect(plantsIn(p)).toBe(24);
    expect(regions(p)[0]).toMatchObject({ x: 0, y: 0, h: 120, w: 90 });
  });

  it('plants what fits when more were asked for', () => {
    const p = proposed(leek, place(), { amount: { plants: 500 } });
    expect(plantsIn(p)).toBe(80);
  });

  it('takes half of the free ground', () => {
    const p = proposed(leek, place(), { amount: { share: 0.5 } });
    expect(plantsIn(p)).toBeGreaterThanOrEqual(40);
    expect(plantsIn(p)).toBeLessThanOrEqual(48);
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
    const p = proposed(leek, place(), { from: '2027-03-20' });
    expect(p.sowings[0]?.plan.sowIndoors).toEqual({ from: '2027-03-20', to: '2027-03-26' });
  });

  it('takes a crop that is growing already', () => {
    const at = place({ today: '2026-12-24' });
    const started = { stage: 'plantOut', date: '2026-07-04' } as const;
    const [s] = proposed(leek, at, { started }).sowings;
    expect(s?.actual).toEqual({ plantOut: '2026-07-04' });
    expect(s?.plan.plantOut).toEqual({ from: '2026-07-04', to: '2026-07-04' });
    expect(s?.plan.sowIndoors?.from).toBe('2026-04-25');
    expect(s).toMatchObject({ from: '2026-07-04' });
    expect(s?.until && s.until > '2026-12-24').toBe(true);
  });

  it('counts a crop sown where it grows from the day it was sown', () => {
    const at = place({ today: '2027-08-01' });
    const method = runnerBean.methods.find((m) => m.id === 'direct-sow');
    const started = { stage: 'sowDirect', date: '2027-06-01' } as const;
    const [s] = proposed(runnerBean, at, { started, ...(method && { method }) }).sowings;
    expect(s).toMatchObject({ actual: { sowDirect: '2027-06-01' }, from: '2027-06-01' });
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

  it('stops when the season does, and says how many there is time for', () => {
    const late = place({ today: '2027-07-01' });
    const p = four({}, late);
    expect(p.stoppedBySeason).toBe(true);
    expect(p.sowings.length).toBeLessThan(4);
    expect(mostTimes(p, frost)).toBe(p.sowings.length);
  });

  it('suggests how often from the crop', () => {
    expect(usualRepeat(lettuce)).toEqual({ everyDays: 14, times: 4 });
    expect(usualRepeat(firstEarlyPotato)).toEqual({ everyDays: 21, times: 4 });
  });
});
