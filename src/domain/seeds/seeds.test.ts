import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { addDays } from '../dates';
import { describeReasons } from '../reasons';
import { nextPlan, nextStart, referenceFrost, seasonYearOf, startWords } from '../schedule';
import type { Crop, GrowItem, ISODate, Planting, SeedPacket, TaskState } from '../types';
import {
  boughtFor,
  datesOfNew,
  enoughKey,
  leftAs,
  notGrowingKey,
  packetState,
  replaceList,
  type SeedBox,
  type Sowable,
  seedNews,
  sowableFromBox,
  stepDown,
  stockName,
  stocksOf,
} from '.';

const DECEMBER = '2026-12-24';

let count = 0;
const meta = () => ({
  id: `row-${++count}`,
  createdAt: count,
  updatedAt: count,
  deletedAt: null,
  rev: 1,
});

const cropOf = (id: string): Crop => {
  const crop = builtInCrops.find((c) => c.id === id);
  if (!crop) throw new Error(`No crop "${id}"`);
  return crop;
};

const packet = (cropId: string, over: Partial<SeedPacket> = {}): SeedPacket => ({
  ...meta(),
  cropId,
  varietyName: '',
  ...over,
});

/** A planting as it is planned from a day on. */
const planted = (
  cropId: string,
  from: ISODate,
  { methodId, ...over }: Partial<Planting> = {},
): Planting => {
  const crop = cropOf(cropId);
  const method = crop.methods.find(({ id }) => id === methodId) ?? crop.methods[0];
  if (!method) throw new Error(`${cropId} has no methods`);
  const plan = nextPlan({ crop, method }, referenceFrost(2027), from);
  return {
    ...meta(),
    plotId: 'plot',
    bedId: 'bed-4',
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear: seasonYearOf(plan) ?? 2027,
    plan,
    actual: {},
    seed: 1,
    ...over,
  };
};

/** The same, once it has been sown or planted. */
const started = (planting: Planting, on: ISODate): Planting => {
  const first = (['sowIndoors', 'sowDirect'] as const).find((stage) => planting.plan[stage]);
  return { ...planting, actual: { [first ?? 'plantOut']: on } };
};

/** A crop on the grow list, which has no bed yet. */
const listed = (cropId: string, over: Partial<GrowItem> = {}): GrowItem => ({
  ...meta(),
  plotId: 'plot',
  seasonYear: 2027,
  cropId,
  ...over,
});

const dismissed = (taskKey: string): TaskState => ({ ...meta(), taskKey, state: 'dismissed' });

const boxOf = (over: Partial<SeedBox>): SeedBox => ({
  packets: [],
  plantings: [],
  growItems: [],
  beds: [{ id: 'bed-4', cover: 'open' }],
  taskStates: [],
  crops: (id) => builtInCrops.find((crop) => crop.id === id),
  frost: referenceFrost(2027),
  today: DECEMBER,
  ...over,
});

const names = {
  stock: (cropId: string, unit: Parameters<typeof stockName>[1] | 'g') =>
    stockName(cropOf(cropId), unit === 'g' ? 'seeds' : unit),
};
const why = (reasons: Parameters<typeof describeReasons>[0]) => describeReasons(reasons, names);

const judged = (row: SeedPacket, today: ISODate) =>
  packetState(row, cropOf(row.cropId), referenceFrost(Number(today.slice(0, 4))), today);
const stateOf = (row: SeedPacket, today: ISODate = DECEMBER) => judged(row, today).state;

describe('what is in a packet', () => {
  it('knows what each crop comes as', () => {
    expect(stocksOf(cropOf('leek'))).toEqual(['seeds']);
    expect(stocksOf(cropOf('onion'))).toEqual(['seeds', 'sets']);
    expect(stocksOf(cropOf('garlic'))).toEqual(['cloves']);
    expect(stocksOf(cropOf('dahlia'))).toEqual(['seeds', 'tubers']);
    expect(stocksOf(cropOf('potato-maincrop'))).toEqual(['tubers']);
    expect(stocksOf(cropOf('strawberry'))).toEqual(['plants']);
  });

  it('has a name for it that starts a sentence', () => {
    expect(stockName(cropOf('leek'), 'seeds')).toBe('Leek seed');
    expect(stockName(cropOf('tomato-greenhouse'), 'seeds')).toBe('Tomato seed');
    expect(stockName(cropOf('potato-first-early'), 'tubers')).toBe('Seed potatoes');
    expect(stockName(cropOf('jerusalem-artichoke'), 'tubers')).toBe('Jerusalem artichoke tubers');
    expect(stockName(cropOf('garlic'), 'cloves')).toBe('Garlic cloves');
    expect(stockName(cropOf('apple'), 'plants')).toBe('Apple trees');
  });

  it('goes down a step at a time', () => {
    expect(stepDown('full')).toBe('most');
    expect(stepDown('most')).toBe('some');
    expect(stepDown('some')).toBe('empty');
    expect(stepDown('empty')).toBe('empty');
    expect(stepDown(undefined)).toBe('most');
  });

  it('forgets a number that was counted before some was used, and the day of an empty one', () => {
    expect(leftAs('some', DECEMBER)).toEqual({
      amount: 'some',
      count: undefined,
      finishedOn: undefined,
    });
    expect(leftAs('empty', DECEMBER)).toMatchObject({ amount: 'empty', finishedOn: DECEMBER });
  });
});

describe('packetState for seed', () => {
  it('goes by the age that the seed will have at its next sowing', () => {
    const parsnip = judged(packet('parsnip', { packedYear: 2026 }), DECEMBER);
    expect(parsnip.state).toBe('replace');
    expect(why(parsnip.reasons)).toBe(
      'Parsnip seed rarely keeps beyond a year, and this will be a year old at its next sowing.',
    );
    expect(stateOf(packet('tomato', { packedYear: 2026 }))).toBe('good');
    // While this year's sowing season is open, this year's seed is new.
    expect(stateOf(packet('parsnip', { packedYear: 2026 }), '2026-04-01')).toBe('use-this-year');
  });

  it.each([
    // Carrot keeps for 3 years, leek for 1 to 2, and tomato for 3 to 4.
    ['carrot', ['good', 'good', 'use-this-year', 'test-first', 'replace']],
    ['leek', ['good', 'use-this-year', 'test-first', 'replace', 'replace']],
    ['tomato', ['good', 'good', 'good', 'use-this-year', 'test-first']],
    // Red clover has no figure of its own, so it counts as keeping for 2 to 3.
    ['red-clover', ['good', 'good', 'use-this-year', 'test-first', 'replace']],
  ])('takes %s from good to replace as it gets older', (cropId, states) => {
    const years = states.map((_, age) => 2027 - age);
    expect(years.map((packedYear) => stateOf(packet(cropId, { packedYear })))).toEqual(states);
  });

  it('says when its figure is a general one', () => {
    const { reasons } = judged(packet('red-clover', { packedYear: 2026 }), DECEMBER);
    expect(why(reasons)).toMatch(/^Most seed keeps about 2 to 3 years/);
  });

  it('counts a packet with no year as good, and says that the year is missing', () => {
    const { state, reasons } = judged(packet('leek'), DECEMBER);
    expect(state).toBe('good');
    expect(why(reasons)).toBe(
      'Leek seed keeps about 1 to 2 years, and there is no year on this packet.',
    );
  });

  it('counts a sow-by date for a step, and never for less than a test', () => {
    const past = { sowBy: '2026-09-30' };
    expect(stateOf(packet('tomato', { packedYear: 2026, ...past }))).toBe('test-first');
    expect(stateOf(packet('tomato', { packedYear: 2024, ...past }))).toBe('test-first');
    expect(stateOf(packet('tomato', { packedYear: 2023, ...past }))).toBe('replace');
    expect(stateOf(packet('tomato', past))).toBe('test-first');
    expect(stateOf(packet('tomato', { sowBy: '2028-09-30' }))).toBe('good');
  });

  it('holds a sow-by date against the next sowing, which is what the seed is for', () => {
    const { state, reasons } = judged(packet('tomato', { sowBy: '2026-12-31' }), DECEMBER);
    expect(state).toBe('test-first');
    expect(why(reasons)).toBe(
      "The packet says to sow it by Dec '26, which is before it can next be sown.",
    );
  });

  it('takes the word of a test for a year', () => {
    const old = { packedYear: 2020, testedOn: '2026-12-01' };
    expect(stateOf(packet('carrot', old))).toBe('use-this-year');
    expect(stateOf(packet('carrot', old), '2027-12-02')).toBe('replace');
  });

  it('replaces what is used up, however new it is', () => {
    for (const used of [{ amount: 'empty' as const }, { count: 0 }, { finishedOn: DECEMBER }]) {
      const { state, reasons } = judged(
        packet('leek', { packedYear: 2027, ...used, unit: 'seeds' }),
        DECEMBER,
      );
      expect(state).toBe('replace');
      expect(why(reasons)).toBe('None left.');
    }
  });

  it('never calls seed dead or expired, and says about for every estimate', () => {
    for (const crop of builtInCrops) {
      for (const packedYear of [undefined, 2027, 2026, 2024, 2019]) {
        const { reasons } = judged(
          packet(crop.id, { ...(packedYear && { packedYear }) }),
          DECEMBER,
        );
        const words = why(reasons);
        expect(words).not.toMatch(/dead|expired|undefined|NaN/i);
        if (/\d years?,/.test(words)) expect(words).toContain('keeps about');
      }
    }
  });
});

describe('packetState for sets, tubers, cloves and plants', () => {
  const fresh = (cropId: string, today: ISODate) => {
    const crop = cropOf(cropId);
    const stock = stocksOf(crop).at(-1) ?? 'plants';
    return packet(cropId, {
      unit: stock,
      ...datesOfNew({ crop, stock }, referenceFrost(2027), today),
    });
  };

  it('replaces last season’s seed potatoes and never asks for a test', () => {
    const old = judged(packet('potato-maincrop', { packedYear: 2026 }), DECEMBER);
    expect(old.state).toBe('replace');
    expect(why(old.reasons)).toBe('Seed potatoes do not keep until the next planting season.');
    const { state, reasons } = judged(fresh('potato-maincrop', DECEMBER), DECEMBER);
    expect(state).toBe('good');
    expect(why(reasons)).toMatch(/^Seed potatoes keep for one planting season, so plant them by /);
  });

  it.each(['2026-09-20', '2027-01-10'])(
    'keeps garlic from %s until the end of spring',
    (bought) => {
      const garlic = fresh('garlic', bought);
      expect(stateOf(garlic, '2027-02-10')).toBe('good');
      expect(stateOf(garlic, '2027-04-28')).toBe('replace');
      // The same without the last day, as long as the year tells the two seasons apart.
      if (bought < '2027') {
        const { sowBy: _, ...undated } = garlic;
        expect(stateOf(undated, '2027-02-10')).toBe('good');
        expect(stateOf(undated, '2027-04-28')).toBe('replace');
      }
    },
  );

  it('says nothing about seed life for the sets of a crop that is sown as well', () => {
    const sets = judged(packet('onion', { unit: 'sets', packedYear: 2025 }), DECEMBER);
    expect(why(sets.reasons)).toBe('Onion sets do not keep until the next planting season.');
    const seed = judged(packet('onion', { packedYear: 2026 }), DECEMBER);
    expect(why(seed.reasons)).toMatch(/^Onion seed keeps about 1 to 2 years/);
  });

  it('counts them as good when there is no year, and says that it is missing', () => {
    const { state, reasons } = judged(packet('onion', { unit: 'sets' }), DECEMBER);
    expect(state).toBe('good');
    expect(why(reasons)).toBe(
      'Onion sets keep for one planting season, and there is no year on this packet.',
    );
  });

  it('takes the user’s word for them until the end of the season', () => {
    const kept = packet('potato-maincrop', { packedYear: 2026, testedOn: DECEMBER });
    expect(stateOf(kept)).toBe('use-this-year');
    expect(stateOf(kept, '2027-04-10')).toBe('use-this-year');
    expect(stateOf(kept, '2027-08-01')).toBe('replace');
  });
});

describe('sowableFromBox', () => {
  const today = '2027-03-01';
  const rowsOf = (over: Partial<SeedBox>): Sowable[] => {
    const { now, soon, later, nextYear } = sowableFromBox(boxOf(over));
    return [...now, ...soon, ...later, ...nextYear];
  };

  it('sorts packets by when they can next be started', () => {
    const packets = ['leek', 'broad-bean', 'dwarf-french-bean', 'spring-cabbage'].map((id) =>
      packet(id, { packedYear: 2027 }),
    );
    const empty = packet('leek', { amount: 'empty' });
    const { now, soon, later, nextYear } = sowableFromBox(
      boxOf({ packets: [...packets, empty], today }),
    );
    expect(now.map(({ crop }) => crop.id).sort()).toEqual(['broad-bean', 'leek']);
    for (const { crop, start } of now) {
      expect(startWords(crop, start, today)).toMatch(/^Sow (indoors|outdoors) now, until /);
    }
    expect([...soon, ...later].map(({ crop }) => crop.id)).toContain('dwarf-french-bean');
    expect([...now, ...soon, ...later, ...nextYear].map(({ packet: p }) => p.id)).not.toContain(
      empty.id,
    );
  });

  it('puts what closes first at the top, and says what is for next year', () => {
    const packets = builtInCrops
      .filter((crop) => stocksOf(crop)[0] === 'seeds')
      .map(({ id }) => packet(id, { packedYear: 2027 }));
    const { now, soon, later, nextYear } = sowableFromBox(boxOf({ packets, today: '2027-08-20' }));
    expect(now.length + soon.length + later.length + nextYear.length).toBe(packets.length);
    const opens = [...soon, ...later, ...nextYear].map(({ start }) => start.window.from);
    expect(opens).toEqual([...opens].sort());
    expect(later.every(({ start }) => start.window.from < '2028')).toBe(true);
    expect(nextYear.every(({ start }) => start.window.from >= '2028')).toBe(true);
  });

  it('starts sets from sets, and seed from seed', () => {
    const packets = [
      packet('onion', { unit: 'sets', packedYear: 2027 }),
      packet('onion', { packedYear: 2027 }),
    ];
    const rows = rowsOf({ packets, today });
    const methodOf = (p: SeedPacket | undefined) =>
      rows.find(({ packet: { id } }) => id === p?.id)?.start.method.id;
    expect(methodOf(packets[0])).toBe('sets');
    expect(methodOf(packets[1])).toMatch(/sow$/);
  });

  it('has a variety wait for the season that it is meant for, unless another one is open', () => {
    const beans = (varietyId: string) => packet('broad-bean', { varietyId, packedYear: 2026 });
    const [autumn, spring] = [beans('aquadulce-claudia'), beans('witkiem-manita')];
    const startOf = (row: SeedPacket, day: ISODate) => {
      const { now, soon, later, nextYear } = sowableFromBox(boxOf({ packets: [row], today: day }));
      const start = [...now, ...soon, ...later, ...nextYear][0]?.start;
      return start && { isOpen: start.isOpen, id: start.method.id, from: start.window.from };
    };
    expect(startOf(autumn, DECEMBER)).toEqual({
      isOpen: false,
      id: 'autumn-direct-sow',
      from: '2027-10-29',
    });
    expect(startOf(spring, DECEMBER)).toMatchObject({ id: 'direct-sow', from: '2027-03-03' });
    // They can go in now, though this is not what they are for.
    expect(startOf(autumn, today)).toMatchObject({ isOpen: true, id: 'indoor-sow' });
    expect(startOf(spring, '2027-11-05')).toMatchObject({ isOpen: false, id: 'direct-sow' });
    // Hardly any onion can be sown in August. Sets that are sold in autumn all can go in then.
    const onions = (over: Partial<SeedPacket>) => packet('onion', { packedYear: 2027, ...over });
    const august = '2027-08-15';
    expect(startOf(onions({}), august)).toMatchObject({ isOpen: false, id: 'indoor-sow' });
    expect(startOf(onions({ varietyId: 'toughball' }), august)).toMatchObject({
      isOpen: true,
      id: 'autumn-indoor-sow',
    });
    expect(startOf(onions({ unit: 'sets' }), '2027-09-20')).toMatchObject({
      isOpen: true,
      id: 'autumn-sets',
    });
  });

  it('judges it by the age that it will have by then', () => {
    const beans = (varietyId: string) => packet('broad-bean', { varietyId, packedYear: 2025 });
    expect(judged(beans('aquadulce-claudia'), DECEMBER).nextUse).toBe('2027-10-29');
    expect(judged(beans('aquadulce-claudia'), '2027-03-10').nextUse).toBe('2027-03-10');
    expect(judged(beans('witkiem-manita'), DECEMBER).nextUse).toMatch(/^2027-0[23]/);
    // Onions for spring are too old by the next one, and are not saved by an autumn planting.
    const sets = (varietyId: string) =>
      packet('onion', { varietyId, unit: 'sets', packedYear: 2026 });
    expect(stateOf(sets('sturon'))).toBe('replace');
    expect(stateOf(sets('shakespeare'), '2026-10-20')).toBe('good');
  });

  it('leaves out old sets, and keeps old seed with its state', () => {
    const packets = [
      packet('shallot', { unit: 'sets', packedYear: 2025 }),
      packet('carrot', { packedYear: 2019 }),
    ];
    const rows = rowsOf({ packets, today });
    expect(rows.map(({ crop, state }) => [crop.id, state])).toEqual([['carrot', 'replace']]);
  });

  it('says which plantings already use a packet', () => {
    const packets = [
      packet('leek', { varietyId: 'musselburgh', varietyName: 'Musselburgh' }),
      packet('broad-bean', { varietyName: 'Something else' }),
      packet('carrot'),
    ];
    const leeks = planted('leek', today, { varietyId: 'musselburgh' });
    const typed = planted('leek', today, { varietyName: 'MUSSELBURGH' });
    const other = planted('leek', today, { varietyName: 'Oarsman' });
    const sown = planted('carrot', today, { actual: { sowDirect: '2027-03-01' } });
    const beans = planted('broad-bean', today);
    const plantings = [leeks, typed, other, sown, beans];
    const rows = rowsOf({ packets, plantings, today });
    const inPlan = (id: string) =>
      rows
        .find(({ crop }) => crop.id === id)
        ?.inPlan.map(({ planting }) => planting?.id)
        .sort();
    expect(inPlan('leek')).toEqual([leeks.id, typed.id].sort());
    expect(inPlan('broad-bean')).toEqual([beans.id]);
    expect(inPlan('carrot')).toEqual([]);
  });

  it('says what has been sown for this season already, as long as it grows', () => {
    const packets = [packet('leek', { varietyName: 'Musselburgh' })];
    const sown = started(planted('leek', '2027-03-02'), '2027-03-02');
    const underWay = (planting: Planting, on: ISODate) => {
      const [row] = rowsOf({ packets, plantings: [planting], today: on });
      expect(row?.inPlan).toEqual([]);
      return row?.underWay.map(({ start }) => start);
    };
    expect(underWay(sown, '2027-03-05')).toEqual(['2027-03-02']);
    // Nothing came up, so it can be sown again.
    expect(underWay({ ...sown, failed: true }, '2027-03-25')).toEqual([]);
    // In autumn the packet is for next year, and the leeks in the ground are this year's.
    expect(underWay(sown, '2027-10-01')).toEqual([]);
  });

  it('counts what was sown in autumn for the spring that it is picked in', () => {
    const packets = [packet('broad-bean')];
    const autumn = planted('broad-bean', '2026-11-05', { methodId: 'autumn-direct-sow' });
    const plantings = [started(autumn, '2026-11-05')];
    const [row] = rowsOf({ packets, plantings, today });
    expect(row?.underWay).toMatchObject([{ start: '2026-11-05' }]);
  });

  it('counts a crop on the grow list as planned, and only once', () => {
    const packets = [packet('leek'), packet('carrot')];
    const leek = listed('leek');
    const carrot = listed('carrot');
    const plantings = [planted('carrot', today, { growItemId: carrot.id })];
    const rows = rowsOf({ packets, growItems: [leek, carrot], plantings, today });
    const inPlan = (id: string) => rows.find(({ crop }) => crop.id === id)?.inPlan;
    expect(inPlan('leek')).toMatchObject([{ item: { id: leek.id } }]);
    expect(inPlan('leek')?.[0]?.planting).toBeUndefined();
    expect(inPlan('carrot')).toMatchObject([{ planting: { growItemId: carrot.id } }]);
  });
});

describe('replaceList', () => {
  const linesOf = (over: Partial<SeedBox>) =>
    replaceList(boxOf(over)).map((line) => [
      line.crop.id,
      line.varietyName,
      line.why,
      why(line.reasons),
    ]);

  it('gives each reason to buy once', () => {
    const packets = [
      packet('leek', { varietyId: 'musselburgh', varietyName: 'Musselburgh', amount: 'empty' }),
      packet('parsnip', { varietyName: 'Gladiator', packedYear: 2026 }),
      packet('carrot', { varietyName: 'Nantes 2', packedYear: 2026, sowBy: '2026-09-30' }),
      packet('tomato', { varietyName: 'Moneymaker', packedYear: 2026 }),
      packet('potato-maincrop', { varietyName: 'Desiree', packedYear: 2026 }),
    ];
    const plantings = [planted('climbing-french-bean', '2027-05-10', { plantCount: 24 })];
    expect(linesOf({ packets, plantings })).toEqual([
      [
        'climbing-french-bean',
        '',
        'missing',
        'Your plan needs about 30 seeds, and there are none in the box.',
      ],
      ['carrot', 'Nantes 2', 'old', expect.stringMatching(/^Its sow-by date was in Sep '26\. /)],
      ['leek', 'Musselburgh', 'used-up', 'None left.'],
      ['parsnip', 'Gladiator', 'old', expect.stringMatching(/^Parsnip seed rarely keeps/)],
      [
        'potato-maincrop',
        'Desiree',
        'old',
        'Seed potatoes do not keep until the next planting season.',
      ],
    ]);
  });

  it('has one line for a variety with two old packets, and none once there is a fresh one', () => {
    const old = [
      packet('parsnip', { varietyName: 'Gladiator', packedYear: 2025 }),
      packet('parsnip', { varietyName: 'gladiator', packedYear: 2024, amount: 'empty' }),
    ];
    const [line, ...others] = replaceList(boxOf({ packets: old }));
    expect(others).toEqual([]);
    expect(line?.packet?.id).toBe(old[0]?.id);

    if (!line) throw new Error('No line');
    const bought = { ...meta(), ...boughtFor(line, boxOf({})) };
    expect(bought).toMatchObject({
      cropId: 'parsnip',
      varietyName: 'Gladiator',
      packedYear: 2027,
      amount: 'full',
    });
    expect(replaceList(boxOf({ packets: [...old, bought] }))).toEqual([]);
  });

  it('buys sets for a planting that starts from sets, and dates them', () => {
    const plantings = [
      planted('onion', '2027-03-15', { methodId: 'sets', varietyName: 'Sturon', plantCount: 50 }),
    ];
    const [line] = replaceList(boxOf({ plantings }));
    if (!line) throw new Error('No line');
    expect(why(line.reasons)).toBe('Your plan needs about 50 sets, and there are none in the box.');
    const bought = { ...meta(), ...boughtFor(line, boxOf({})) };
    expect(bought).toMatchObject({ unit: 'sets', varietyName: 'Sturon', packedYear: 2027 });
    expect(bought.sowBy).toMatch(/^2027-0[45]/);
    expect(stateOf(bought)).toBe('good');
    expect(replaceList(boxOf({ plantings, packets: [bought] }))).toEqual([]);
  });

  it('needs no packet for bought plants, or for what is in the ground', () => {
    const plantings = [
      planted('leek', '2027-05-10', { methodId: 'plants' }),
      planted('carrot', '2027-04-10', { actual: { sowDirect: '2027-04-10' } }),
      planted('strawberry', '2027-04-10', { plan: {}, actual: {} }),
    ];
    expect(linesOf({ plantings, today: '2027-04-12' })).toEqual([]);
  });

  it('says when too little is left for the plan', () => {
    const seeds = { varietyName: 'Musselburgh', packedYear: 2027 };
    const plantings = [planted('leek', '2027-03-10', { plantCount: 60 })];
    const counted = packet('leek', { ...seeds, count: 40, unit: 'seeds' });
    expect(linesOf({ packets: [counted], plantings })).toEqual([
      ['leek', 'Musselburgh', 'low', 'Your plan needs about 75 seeds. About 40 seeds left.'],
    ]);
    expect(linesOf({ packets: [{ ...counted, count: 75 }], plantings })).toEqual([]);
    expect(linesOf({ packets: [{ ...counted, count: 2, unit: 'g' }], plantings })).toEqual([]);
  });

  it('knows that it is too little when only a part of the plan is counted', () => {
    const plantings = [planted('leek', '2027-03-10', { plantCount: 20 })];
    const growItems = [listed('leek')];
    const packets = [packet('leek', { packedYear: 2027, count: 3, unit: 'seeds' })];
    expect(linesOf({ packets, plantings, growItems })).toEqual([
      ['leek', '', 'low', '2 sowings planned from it. About 3 seeds left.'],
    ]);
    const enough = [packet('leek', { packedYear: 2027, count: 25, unit: 'seeds' })];
    expect(linesOf({ packets: enough, plantings, growItems })).toEqual([]);
  });

  it('takes some seed for enough for one sowing', () => {
    const some = packet('radish', { packedYear: 2027, amount: 'some' });
    const sowings = ['2027-03-10', '2027-04-10', '2027-05-10'].map((from) =>
      planted('radish', from),
    );
    expect(linesOf({ packets: [some], plantings: sowings.slice(0, 1) })).toEqual([]);
    expect(linesOf({ packets: [some], plantings: sowings })).toEqual([
      ['radish', '', 'low', '3 sowings planned from it. Only some left.'],
    ]);
    expect(linesOf({ packets: [{ ...some, amount: 'most' }], plantings: sowings })).toEqual([]);
  });

  it('lets a planting without a variety use any packet of the crop', () => {
    const packets = [
      packet('leek', { varietyName: 'Porbella', amount: 'empty' }),
      packet('leek', { varietyName: 'Musselburgh', packedYear: 2027 }),
    ];
    const plantings = [planted('leek', '2027-03-10')];
    expect(linesOf({ packets, plantings })).toEqual([
      ['leek', 'Porbella', 'used-up', 'None left.'],
    ]);
  });

  it('puts plantings of a crop without a variety on the line of the one that has', () => {
    const plantings = [
      planted('beetroot', '2027-04-10'),
      planted('beetroot', '2027-05-10', { varietyName: 'Boltardy' }),
    ];
    expect(linesOf({ plantings })).toEqual([
      ['beetroot', 'Boltardy', 'missing', 'In your plan, and not in the box.'],
    ]);
  });

  it('asks for seed for the grow list too, as long as there is time', () => {
    const growItems = [
      listed('beetroot', { varietyName: 'Boltardy' }),
      // Those that come as plants are bought when they go in.
      listed('strawberry'),
    ];
    const line = ['beetroot', 'Boltardy', 'missing', 'In your plan, and not in the box.'];
    expect(linesOf({ growItems })).toEqual([line]);
    const box = [packet('beetroot', { varietyName: 'boltardy', packedYear: 2027 })];
    expect(linesOf({ growItems, packets: box })).toEqual([]);
    // How many plants there will be is not known yet, so it asks for no number.
    const plantings = [planted('beetroot', '2027-05-10', { plantCount: 40 })];
    expect(replaceList(boxOf({ growItems, plantings }))[0]).not.toHaveProperty('need');
    // It was wanted for 2027. In October that has gone by.
    expect(linesOf({ growItems, today: '2027-10-15' })).toEqual([]);
  });

  it('leaves a line out for the season once it is settled', () => {
    const packets = [packet('parsnip', { varietyName: 'Gladiator', packedYear: 2025 })];
    const [line] = replaceList(boxOf({ packets }));
    if (!line) throw new Error('No line');
    const taskStates = [dismissed(notGrowingKey(line))];
    expect(taskStates[0]?.taskKey).toBe('seed:parsnip:gladiator:2027');
    expect(replaceList(boxOf({ packets, taskStates }))).toEqual([]);
    expect(replaceList(boxOf({ packets, taskStates, today: '2027-12-01' }))).toHaveLength(1);

    const some = packet('radish', { packedYear: 2027, amount: 'some' });
    const plantings = ['2027-03-10', '2027-04-10'].map((from) => planted('radish', from));
    const enough = [dismissed(enoughKey(some.id, 2027))];
    expect(replaceList(boxOf({ packets: [some], plantings, taskStates: enough }))).toEqual([]);
    // It was enough then. Once it is used up, that no longer counts.
    const empty = { ...some, amount: 'empty' as const };
    expect(replaceList(boxOf({ packets: [empty], plantings, taskStates: enough }))).toHaveLength(1);
  });
});

describe('seedNews', () => {
  const old = packet('parsnip', { packedYear: 2025 });
  const beans = packet('broad-bean', { packedYear: 2027 });

  it('brings up the order from November to January, until it is put away', () => {
    const news = seedNews(boxOf({ packets: [old] }));
    expect(news).toMatchObject({ kind: 'order', key: 'seed:order:2027' });
    expect(seedNews(boxOf({ packets: [old], today: '2027-01-20' }))).toMatchObject({
      key: 'seed:order:2027',
    });
    expect(seedNews(boxOf({ packets: [old], today: '2027-02-02' }))).toBeNull();
    const taskStates = [dismissed('seed:order:2027')];
    expect(seedNews(boxOf({ packets: [old], taskStates }))).toBeNull();
    expect(seedNews(boxOf({ packets: [beans] }))).toBeNull();
  });

  it('says when the time has come for a packet that the plan does not use', () => {
    const { start } = sowableFromBox(boxOf({ packets: [beans] })).nextYear[0] ?? {};
    if (!start) throw new Error('No start');
    const today = addDays(start.window.from, 3);
    const news = seedNews(boxOf({ packets: [beans], today }));
    expect(news).toMatchObject({ kind: 'sow', row: { packet: { id: beans.id } } });
    const waiting = planted('broad-bean', today);
    for (const planting of [waiting, started(waiting, today)]) {
      expect(seedNews(boxOf({ packets: [beans], plantings: [planting], today }))).toBeNull();
    }
    expect(seedNews(boxOf({ packets: [beans], today: addDays(today, 20) }))).toBeNull();
    const taskStates = [dismissed(news?.key ?? '')];
    expect(seedNews(boxOf({ packets: [beans], taskStates, today }))).toBeNull();
  });
});

it('dates a new packet for its next sowing', () => {
  const frost = referenceFrost(2027);
  for (const crop of builtInCrops) {
    for (const stock of stocksOf(crop)) {
      for (const today of ['2026-09-10', DECEMBER, '2027-03-20', '2027-06-20']) {
        const bought = packet(crop.id, {
          unit: stock,
          ...datesOfNew({ crop, stock }, frost, today),
        });
        expect(['good', 'use-this-year'], `${crop.id} ${stock} ${today}`).toContain(
          stateOf(bought, today),
        );
        expect(Boolean(bought.sowBy)).toBe(stock !== 'seeds');
      }
    }
    const { window } = nextStart({ crop }, frost, DECEMBER);
    expect(window.from <= window.to).toBe(true);
  }
});
