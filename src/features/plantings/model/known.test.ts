import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { frostUnderCover, nextPlan } from '@/domain/schedule';
import {
  allCrops,
  firstEarlyPotato,
  frost,
  garlic,
  leek,
  lettuce,
} from '@/domain/schedule/test-crops';
import { isForBeds } from '@/domain/spacing';
import type { Crop, CropMethod, GrowItem, Planting, Shape } from '@/domain/types';
import type { Grown } from './grown';
import {
  askedOn,
  type Filled,
  listedAs,
  listedFor,
  listedWith,
  type Planted,
  plannedAs,
  wishOf,
} from './known';
import { type Place, propose, usualRepeat, usualWish } from './propose';
import { aBed, aGrown, day } from './test-grown';
import type { Own } from './when';

const today = '2027-01-05';
const april = { from: '2027-04-01', to: '2027-04-30' };
const at = (on = today): Place => ({ bed: aBed, neighbours: [], frost, today: on });
const growing = (crop: Crop) => ({ crop, variety: undefined });
/** Beans that are meant for autumn, and can be sown in spring. */
const aquadulce = {
  crop: builtInCatalogue.crop('broad-bean') as Crop,
  variety: builtInCatalogue.variety('broad-bean', 'aquadulce-claudia'),
};

const item = (crop: Crop, over: Partial<GrowItem> = {}): GrowItem => ({
  id: crop.id,
  plotId: 'plot',
  cropId: crop.id,
  seasonYear: 2027,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  ...over,
});

/** The plantings that the form would save for what was asked. */
function planned(crop: Crop, own: Own = {}, on = today, over: Partial<Planting> = {}): Grown[] {
  const usual = usualWish(growing(crop), at(on), own);
  const { sowings, wish } = propose(
    growing(crop),
    { ...usual, ...own, method: own.method ?? usual.method },
    at(on),
  );
  return sowings.map(({ plan, pinned, region, fit, seasonYear }, i) =>
    aGrown(on, crop, {
      id: `${crop.id} ${i}`,
      methodId: wish.method.id,
      layout: wish.layout,
      plan,
      ...(pinned.length > 0 && { pinned }),
      ...(region && { region }),
      ...(fit.pattern !== 'scatter' && {
        plantCount: fit.count,
        rowDirectionDeg: fit.rowDirectionDeg,
      }),
      seasonYear,
      ...over,
    }),
  );
}

describe('a crop from the grow list', () => {
  it('goes into a bed at the time and in the way that the list says', () => {
    const method = leek.methods.find(({ id }) => id === 'direct-sow');
    const wanted = item(leek, { start: april, methodId: 'direct-sow', amount: 'little' });
    expect(listedAs(wanted, growing(leek), at())).toEqual({
      start: april,
      method,
      amount: { plants: 20 },
    });
    expect(listedAs(item(leek, { plants: 33 }), growing(leek), at()).amount).toEqual({
      plants: 33,
    });
    expect(listedAs(item(lettuce, { succession: true }), growing(lettuce), at()).repeat).toEqual({
      everyDays: 14,
      times: expect.any(Number),
    });
  });

  it('goes in at the best time once the one that was asked for has gone by', () => {
    const late = listedAs(item(lettuce, { start: april }), growing(lettuce), at('2027-05-03'));
    expect(late).toMatchObject({ season: 2027 });
    expect(late).not.toHaveProperty('start');
    expect(usualWish(growing(lettuce), at('2027-05-03'), late).notBefore).toMatch(/^2027-05/);
  });

  it('waits for its season when that is still far off', () => {
    const far = listedAs(item(leek, { seasonYear: 2028 }), growing(leek), at());
    expect(usualWish(growing(leek), at(), far).notBefore).toMatch(/^2028-0/);
  });

  it('goes in for its season, though its variety is at its best in another', () => {
    const beans = { ...item(leek), cropId: 'broad-bean' };
    const inSeason = (seasonYear: number) => {
      const own = listedAs({ ...beans, seasonYear }, aquadulce, at('2026-12-24'));
      const { method, notBefore } = usualWish(aquadulce, at('2026-12-24'), own);
      return { isChosen: own.method !== undefined, way: method.id, from: notBefore };
    };
    expect(inSeason(2027)).toEqual({
      isChosen: false,
      way: 'direct-sow',
      from: expect.stringMatching(/^2027-03/),
    });
    expect(inSeason(2028)).toEqual({
      isChosen: false,
      way: 'autumn-direct-sow',
      from: expect.stringMatching(/^2027-10/),
    });
  });
});

describe('a plan that is changed or moved', () => {
  const [region, other]: [Shape, Shape] = [
    { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    { type: 'rect', x: 150, y: 0, w: 150, h: 120 },
  ];

  it('keeps its dates and its place in its own bed', () => {
    const [leeks] = planned(leek, { start: april }) as [Grown];
    const known = plannedAs([leeks], aBed, aBed, at());
    expect(known).toMatchObject({
      method: { id: leeks.row.methodId },
      kept: [{ plan: leeks.row.plan, pinned: [] }],
      amount: { spots: [{ region: leeks.row.region, plantCount: leeks.row.plantCount }] },
      isTurned: false,
    });
    expect(known).not.toHaveProperty('repeat');
  });

  it('keeps its way of growing and its dates, whatever the library now says of its variety', () => {
    const { crop } = aquadulce;
    const variety = builtInCatalogue.variety('broad-bean', 'witkiem-manita');
    const method = crop.methods.find(({ id }) => id === 'autumn-direct-sow') as CropMethod;
    const plan = nextPlan({ crop, variety, method }, frost, today);
    const over = { methodId: method.id, varietyId: variety?.id, plan };
    const beans = aGrown(today, crop, over, { catalogue: builtInCatalogue });
    const known = plannedAs([beans], aBed, aBed, at());
    expect(known).toMatchObject({ method, season: 2028, kept: [{ plan, pinned: [] }] });
    const wish = { ...usualWish({ crop, variety }, at(), known), ...known, method };
    expect(propose({ crop, variety }, wish, at()).sowings[0]?.plan).toEqual(plan);
  });

  it('stays at its own end of its bed when it needs less ground', () => {
    const [half] = planned(leek, {}, today, { region: other, plantCount: 40 }) as [Grown];
    const fewer = (own: Own) => {
      const wish = { ...usualWish(growing(leek), at(), own), ...own, amount: { plants: 20 } };
      return propose(growing(leek), wish, at()).sowings[0]?.region;
    };
    expect(fewer(plannedAs([half], aBed, aBed, at()))).toMatchObject({ x: 225, w: 75 });
    // In another bed it goes where there is room, from the first end on.
    const moved = plannedAs([half], { id: 'elsewhere' }, aBed, at());
    expect(fewer(moved)).toMatchObject({ x: 0, w: 75 });
  });

  it('keeps what holds it up, also in another bed', () => {
    const [leeks] = planned(leek, {}, today, { support: 'net' }) as [Grown];
    expect(plannedAs([leeks], aBed, aBed, at()).support).toBe('net');
    expect(plannedAs([leeks], { id: 'elsewhere' }, aBed, at()).support).toBe('net');
  });

  it('takes as many plants to another bed', () => {
    const [half] = planned(leek, {}, today, { region, plantCount: 40 }) as [Grown];
    expect(plannedAs([half], { id: 'elsewhere' }, aBed, at()).amount).toEqual({ plants: 40 });
    const [all] = planned(leek) as [Grown];
    const before = all.row.plantCount;
    expect(plannedAs([all], { id: 'elsewhere' }, aBed, at()).amount).toEqual({ share: 1, before });
  });

  it('keeps its repeat sowings together, as far apart as they are', () => {
    const three = planned(lettuce, { repeat: { everyDays: 14, times: 3 } });
    const known = plannedAs(three, aBed, aBed, at());
    expect(known.repeat).toEqual({ everyDays: 14, times: 3 });
    expect(known.kept).toHaveLength(3);
  });

  it('knows when its rows were turned', () => {
    const [leeks] = planned(leek, { amount: { spots: [{ region: other, plantCount: 40 }] } }) as [
      Grown,
    ];
    const turned = (rowDirectionDeg: number) =>
      plannedAs([{ ...leeks, row: { ...leeks.row, rowDirectionDeg } }], aBed, aBed, at()).isTurned;
    const usual = leeks.row.rowDirectionDeg ?? 0;
    expect(turned(usual)).toBe(false);
    expect(turned((usual + 90) % 180)).toBe(true);
  });

  it('is started at the next good time once it is too late for its dates', () => {
    const [potatoes] = planned(firstEarlyPotato) as [Grown];
    const late = aGrown('2027-08-01', firstEarlyPotato, potatoes.row);
    expect(late.expectation.lapsed).toBe(true);
    const known = plannedAs([late], aBed, aBed, at('2027-08-01'));
    expect(known.kept).toBeUndefined();
    const { notBefore } = usualWish(growing(firstEarlyPotato), at('2027-08-01'), known);
    expect(notBefore).toMatch(/^2028-0/);
  });

  it('goes by the bed that it is for, because a cover changes when it is too late', () => {
    const late = '2027-08-15';
    const open = at(late);
    const under = { ...open, frost: frostUnderCover(frost, 'polytunnel') };
    const [method] = lettuce.methods as [CropMethod];
    const plan = nextPlan({ crop: lettuce, method }, under.frost, today);
    const row = aGrown(late, lettuce, { methodId: method.id, plan });
    const keptIn = (place: Place) => plannedAs([row], aBed, aBed, place).kept;
    expect(keptIn(under)).toEqual([{ plan, pinned: [] }]);
    expect(keptIn(open)).toBeUndefined();
  });
});

describe('what was asked for on a form', () => {
  const none = { own: {}, variety: {} };
  const flyaway = { id: 'flyaway', name: 'Flyaway' };
  const askedFor = (now: Filled, opened: Filled, planted: Partial<Planted> = {}) =>
    askedOn(now, opened, { crop: leek, methodId: 'indoor-sow', variety: now.variety, ...planted });

  it('is only what was set there', () => {
    expect(askedFor(none, none)).toEqual({});
    const method = leek.methods.at(-1);
    const repeat = { everyDays: 14, times: 3 };
    expect(askedFor({ own: { start: april, method, repeat }, variety: flyaway }, none)).toEqual({
      start: april,
      methodId: method?.id,
      succession: true,
      varietyId: 'flyaway',
      varietyName: 'Flyaway',
    });
  });

  it('is also what was taken away, and not what it was opened with', () => {
    const wanted = item(lettuce, { start: april, succession: true, methodId: 'direct-sow' });
    const opened = { own: listedAs(wanted, growing(lettuce), at()), variety: flyaway };
    const same = { ...opened.own, start: { ...april } };
    expect(askedFor({ own: { ...same, amount: { plants: 6 } }, variety: flyaway }, opened)).toEqual(
      {},
    );
    const { start: _, repeat: __, method: ___, ...rest } = opened.own;
    const bare = askedFor({ own: rest, variety: {} }, opened);
    expect(bare).toStrictEqual({
      start: undefined,
      methodId: undefined,
      succession: undefined,
      varietyId: undefined,
      varietyName: undefined,
      seedPacketId: undefined,
    });
  });

  it('is the packet that somebody chose, with its variety, and not one that the app took', () => {
    const variety = { ...flyaway, packetId: 'packet' };
    const fields = { varietyId: 'flyaway', varietyName: 'Flyaway', seedPacketId: 'packet' };
    // The app found the only packet there is, which the form shows as well.
    expect(askedFor(none, none, { variety })).toEqual({});
    expect(askedFor({ own: {}, variety: { packetId: 'packet' } }, none, { variety })).toEqual(
      fields,
    );
    // A variety was chosen, and its packet goes with it.
    expect(askedFor({ own: {}, variety: flyaway }, none, { variety })).toEqual(fields);
    // Onion seed settles that they are not grown from sets.
    const onion = builtInCatalogue.crop('onion') as Crop;
    const sown = { crop: onion, methodId: 'indoor-sow' as const, variety };
    expect(askedFor({ own: {}, variety }, none, sown)).toEqual({
      ...fields,
      methodId: 'indoor-sow',
    });
    expect(askedFor({ own: {}, variety: { packetId: null } }, { own: {}, variety })).toStrictEqual({
      varietyId: undefined,
      varietyName: undefined,
      seedPacketId: undefined,
    });
    // Nobody said anything about packets, before or after.
    expect(askedFor({ own: {}, variety: { packetId: null } }, none)).toEqual({});
  });

  it('is another time once a plan does not keep its dates', () => {
    const opened = { own: plannedAs(planned(leek), aBed, aBed, at()), variety: {} };
    expect(askedFor(opened, opened)).toEqual({});
    const { kept: _, method, ...anew } = opened.own;
    expect(askedFor({ own: anew, variety: {} }, opened)).toStrictEqual({
      start: undefined,
      methodId: undefined,
    });
    // The way that the app had chosen for the plan is now one that somebody picked.
    const picked = { own: { ...anew, start: april, method }, variety: {} };
    expect(method).toBeDefined();
    expect(askedFor(picked, opened)).toStrictEqual({ start: april, methodId: method?.id });
    // One that was missed opens without its dates, and nobody has touched the way.
    const missed = { own: { ...anew, method }, variety: {} };
    expect(askedFor(picked, missed)).toStrictEqual({ start: april });
  });
});

describe('a planting that was not picked from the grow list', () => {
  const found = (items: GrowItem[], own: Own = {}) => {
    const [leeks] = planned(leek, own) as [Grown];
    return listedFor(leek, leeks.row, items, [], today)?.id;
  };

  it('is still for the crop that is on it, in that season and about that time', () => {
    expect(found([item(leek)])).toBe('leek');
    expect(found([item(leek, { seasonYear: 2028 })])).toBeUndefined();
    expect(found([item(garlic)])).toBeUndefined();
    expect(found([item(leek, { start: april })], { start: april })).toBe('leek');
    const july = { from: '2027-07-01', to: '2027-07-31' };
    expect(found([item(leek, { start: july })], { start: april })).toBeUndefined();
  });

  it('is for it already while it is only proposed', () => {
    const proposed = (own: Own, variety = {}) => {
      const place = at();
      const choice = { crop: leek, variety: undefined };
      const proposal = propose(choice, { ...usualWish(choice, place, own), ...own }, place);
      return listedWith(proposal, variety, [item(leek)], [], today)?.id;
    };
    expect(proposed({})).toBe('leek');
    expect(proposed({}, { id: 'musselburgh', name: 'Musselburgh' })).toBe('leek');
    expect(proposed({ start: { from: '2028-04-01', to: '2028-04-30' } })).toBeUndefined();
  });

  it('is for none when it has stood for years', () => {
    const old = { plan: {}, methodId: leek.methods[0]?.id ?? '', seasonYear: 2027 };
    expect(listedFor(leek, old as never, [item(leek)], [], today)).toBeUndefined();
  });
});

describe('what the list says about a crop that was planned straight into a bed', () => {
  const back = (crop: Crop, own: Own = {}, on = today) =>
    wishOf(planned(crop, own, on), aBed, { frost, today: on });

  it('is the season, and nothing about a time that nobody asked for', () => {
    for (const crop of allCrops) {
      for (let month = 1; month <= 12; month++) {
        const on = `2027-${String(month).padStart(2, '0')}-10`;
        const wish = back(crop, {}, on);
        expect(wish, `${crop.id} on ${on}`).toMatchObject({
          start: undefined,
          methodId: undefined,
          succession: undefined,
        });
        expect(wish.seasonYear, `${crop.id} on ${on}`).toBeGreaterThanOrEqual(2027);
      }
    }
  });

  it('is the month or the day that was asked for', () => {
    expect(back(leek, { start: april })).toMatchObject({ seasonYear: 2027, start: april });
    expect(back(leek, { start: day('2027-04-18') }).start).toEqual(day('2027-04-18'));
  });

  it('is that it is sown again, but not the week that each sowing has', () => {
    const repeat = { everyDays: 14, times: 4 };
    expect(back(lettuce, { repeat })).toMatchObject({ start: undefined, succession: true });
    // Nobody but the owner would begin in September.
    const late = back(lettuce, { repeat, start: day('2027-09-20') });
    expect(late.start).toEqual(day('2027-09-20'));
  });

  it('is the way of growing when that was a choice', () => {
    const usual = usualWish(growing(leek), at()).method;
    const [other] = leek.methods.filter(({ id }) => id !== usual.id);
    expect(back(leek, { method: other })).toMatchObject({ methodId: other?.id, start: undefined });
  });

  it('is no amount that nobody asked for, whatever ground the form took by itself', () => {
    for (const crop of builtInCatalogue.crops) {
      if (!isForBeds(crop)) continue;
      const asked: Own[] = crop.succession ? [{}, { repeat: usualRepeat(crop) }] : [{}];
      for (const own of asked) {
        const usual = usualWish(growing(crop), at(), own);
        const { sowings } = propose(growing(crop), { ...usual, ...own }, at());
        const rows = sowings.map((sowing) => ({
          row: { ...sowing, methodId: usual.method.id } as unknown as Planting,
          ...growing(crop),
        }));
        // Some need more room than this bed has.
        if (rows.length === 0) continue;
        expect(wishOf(rows, aBed, { frost, today }).amount, crop.id).toBeUndefined();
      }
    }
  });

  it('is about as much as it was in the bed, and the variety', () => {
    const [leeks] = planned(leek, { amount: { plants: 25 } }) as [Grown];
    const named = { ...leeks, row: { ...leeks.row, varietyId: 'x', varietyName: 'Musselburgh' } };
    expect(wishOf([named], aBed, at())).toMatchObject({
      plants: 25,
      amount: undefined,
      varietyId: 'x',
      varietyName: 'Musselburgh',
    });
    // The usual number for the household says nothing that the list does not know.
    expect(back(leek, { amount: { plants: 40 } }).plants).toBeUndefined();
    expect(wishOf([leeks], aBed, { ...at(), household: 4 }).plants).toBe(25);
  });
});
