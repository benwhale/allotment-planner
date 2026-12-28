import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { addDays } from '@/domain/dates';
import { nextPlan, referenceFrost } from '@/domain/schedule';
import type { Amendment, Bed, Crop, GrowItem, Harvest, Planting, Tree } from '@/domain/types';
import { aStructure } from '@/test/drafting';
import { testBed } from '@/test/growing';
import { type BedChoice, bedsFor, type PlotRecords } from './beds';
import { outlookFor } from './index';
import type { Quantity } from './slot';
import { isSameSeries, standsInBed, type Wanted, wantedBy, wantedToMove } from './wanted';

const frost = referenceFrost(2027);
const today = '2027-02-20';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

let count = 0;
const meta = () => ({ id: `row-${++count}`, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 });
const bed = (name: string): Bed => testBed(name.toLowerCase().replace(' ', '-'), { name });

/** Planted a while ago, or planned for a year. */
function planting(
  cropId: string,
  bedId: string,
  seasonYear: number,
  over: Partial<Planting> = {},
): Planting {
  const [method] = crop(cropId).methods;
  if (!method) throw new Error(cropId);
  const plan = nextPlan({ crop: crop(cropId), method }, frost, `${seasonYear}-01-01`);
  return {
    ...meta(),
    plotId: 'plot',
    bedId,
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear,
    plan,
    actual: {},
    seed: 1,
    ...over,
  };
}

const records = (
  beds: Bed[],
  plantings: Planting[],
  amendments: Amendment[] = [],
): PlotRecords => ({
  plot: { northBearingDeg: 0 },
  trees: [],
  areas: [],
  structures: [],
  beds,
  plantings,
  harvests: [],
  amendments,
  problemLogs: [],
  crop: builtInCatalogue.crop,
  variety: builtInCatalogue.variety,
});
const manured = (bedId: string, date: string): Amendment => ({
  ...meta(),
  bedId,
  date,
  kind: 'manure',
});
const choices = (
  cropId: string,
  r: PlotRecords,
  asked: Partial<Pick<GrowItem, 'start' | 'methodId'> & Quantity> = {},
) =>
  bedsFor({ crop: crop(cropId), variety: undefined, seasonYear: 2027, ...asked }, r, frost, today);
const names = (found: BedChoice[], suits: BedChoice['suits']) =>
  found.filter((c) => c.suits === suits).map((c) => c.bed.name);

const tree = (name: string, x: number, over: Partial<Tree> = {}): Tree => ({
  ...meta(),
  plotId: 'plot',
  name,
  cropId: 'apple',
  x,
  y: 60,
  canopyRadiusCm: 150,
  heightCm: 300,
  evergreen: false,
  ...over,
});

describe('a plan that goes to another bed', () => {
  it('asks for the time and the way of growing that it has', () => {
    const row = planting('leek', 'bed-1', 2027, { varietyId: 'musselburgh' });
    const leeks = { crop: crop('leek'), variety: undefined };
    expect(wantedBy([row], leeks)).toMatchObject({
      methodId: row.methodId,
      seasonYear: 2027,
      layout: 'rows',
      kept: [{ plan: row.plan, pinned: [] }],
    });
    expect(wantedBy([{ ...row, support: 'net' }], leeks).support).toBe('net');
    const counted = { ...row, plantCount: 20 };
    expect(wantedBy([counted], leeks)).toMatchObject({ plants: 20 });
    expect(wantedBy([counted, counted, counted], leeks)).toMatchObject({
      plants: 20,
      repeat: { times: 3 },
    });
    // Once nobody can start on it any more, it is for the season after.
    const seasonOn = (day: string) =>
      outlookFor(leeks, wantedBy([row], leeks), frost, day).seasonYear;
    expect([today, '2027-08-20'].map(seasonOn)).toEqual([2027, 2028]);
  });

  it('goes by the time that it has, also when that has just gone by', () => {
    const spuds = planting('potato-maincrop', 'bed-1', 2027);
    const last = spuds.plan.plantOut?.to as string;
    const [free, taken] = [bed('Bed 2'), bed('Bed 3')];
    // There for the rest of the year from the day that the potatoes were to go in.
    const kales = planting('kale', 'bed-3', 2027, { plan: {}, actual: { plantOut: last } });
    const late = addDays(last, 2);
    const found = (day: string) => {
      const r = records([bed('Bed 1'), free, taken], [spuds, kales]);
      return bedsFor(wantedToMove(spuds, r, day) as Wanted, r, frost, day);
    };
    for (const day of [today, late]) {
      expect(names(found(day), 'good')).toEqual(['Bed 1', 'Bed 2']);
      expect(found(day).at(-1)).toMatchObject({ suits: 'poor', room: 'full' });
    }
    expect(
      outlookFor(
        { crop: crop('potato-maincrop'), variety: undefined },
        wantedToMove(spuds, records([], [spuds]), late) as Wanted,
        frost,
        late,
      ),
    ).toMatchObject({
      words: 'Plant soon',
      seasonYear: 2027,
      isPast: false,
    });
  });

  it('goes by itself and with its dates once it has been started', () => {
    const day = '2027-05-20';
    const leeks = planting('leek', 'bed-1', 2027, {
      successionGroupId: 'group',
      actual: { sowIndoors: '2027-03-10' },
    });
    const later = planting('leek', 'bed-1', 2027, { successionGroupId: 'group' });
    // Out before the leeks are planted, there now, and there for the rest of the year.
    const was = planting('radish', 'bed-2', 2027, {
      plan: {},
      actual: { sowDirect: '2027-03-20', clear: '2027-05-10' },
    });
    const stays = planting('kale', 'bed-3', 2027, { plan: {}, actual: { plantOut: '2027-05-15' } });
    const r = records([bed('Bed 1'), bed('Bed 2'), bed('Bed 3')], [leeks, later, was, stays]);
    const wanted = wantedToMove(leeks, r, day) as Wanted;
    expect(wanted).toMatchObject({ own: [leeks.id], repeat: undefined, actual: leeks.actual });
    const found = new Map(bedsFor(wanted, r, frost, day).map((c) => [c.bed.name, c]));
    expect(found.get('Bed 2')).toMatchObject({ suits: 'good', room: 'free' });
    expect(found.get('Bed 3')).toMatchObject({ suits: 'poor', room: 'full' });
    // What stood somewhere until today is in nobody's way there.
    const out = { ...leeks, actual: { sowIndoors: '2027-02-10', plantOut: '2027-04-20' } };
    const [first] = bedsFor(wantedToMove(out, r, day) as Wanted, r, frost, day).filter(
      (c) => c.bed.name === 'Bed 2',
    );
    expect(first?.room).toBe('free');
  });

  it('is known to stand in its bed once it is in the ground, or a crop that goes along is', () => {
    const now = { frost, today: '2027-06-20' };
    const pots = planting('winter-squash', 'bed-1', 2027, {
      actual: { sowIndoors: '2027-05-01' },
      hostId: 'corn',
    });
    const corn = planting('sweetcorn', 'bed-1', 2027, {
      id: 'corn',
      actual: { plantOut: '2027-06-01' },
    });
    const stands = (row: Planting, all: Planting[]) => standsInBed(row, records([], all), now);
    expect(stands(pots, [pots])).toBe(false);
    expect(stands(corn, [corn])).toBe(true);
    expect(stands(pots, [pots, corn])).toBe(true);
    const plan = { ...pots, actual: {} };
    expect(stands(plan, [plan, corn])).toBe(false);
    const gone = { ...corn, actual: { ...corn.actual, clear: '2027-06-10' } };
    expect(stands(pots, [pots, gone])).toBe(false);
    expect(stands({ ...corn, bedId: null }, [{ ...corn, bedId: null }])).toBe(false);
  });

  it('takes its repeat sowings along, and nothing else', () => {
    const lone = planting('radish', 'bed-1', 2027);
    const [first, second] = [0, 1].map((n) =>
      planting('radish', 'bed-1', 2027, { successionGroupId: 'group', successionIndex: n }),
    ) as [Planting, Planting];
    expect(isSameSeries(first, second)).toBe(true);
    expect(isSameSeries(lone, lone)).toBe(true);
    expect(isSameSeries(lone, first)).toBe(false);
    expect(isSameSeries(lone, planting('radish', 'bed-1', 2027))).toBe(false);
    const wanted = wantedToMove(second, records([], [lone, second, first]), today);
    expect(wanted).toMatchObject({ own: [first.id, second.id], repeat: { times: 2 } });
  });

  it('finds no fault with a bed for what is planned among it, nor for what it is planned among', () => {
    const corn = planting('sweetcorn', 'bed-1', 2027);
    const squash = planting('winter-squash', 'bed-1', 2027, { hostId: corn.id });
    const kale = planting('kale', 'bed-1', 2027, {
      region: { type: 'rect', x: 0, y: 0, w: 60, h: 120 },
    });
    const found = (plan: Planting, all: Planting[]) => {
      const r = records([bed('Bed 1')], all);
      return bedsFor(wantedToMove(plan, r, today) as Wanted, r, frost, today)[0];
    };
    expect(found(corn, [corn, squash])).toMatchObject({ suits: 'good', room: 'free' });
    expect(found(squash, [corn, squash])).toMatchObject({
      suits: 'good',
      room: 'shared',
      roomWords: 'Among the sweetcorn.',
    });
    expect(found(corn, [corn, squash, kale])).toMatchObject({ room: 'part' });
  });

  it('leaves the sowings that have been made where they are, and has to do with the rest', () => {
    const found = (firstTakes: number) => {
      const [made, ...toCome] = [0, 1, 2].map((n) =>
        planting('radish', 'bed-1', 2027, {
          successionGroupId: 'group',
          successionIndex: n,
          region: { type: 'rect', x: 0, y: 0, w: n === 0 ? firstTakes : 300, h: 120 },
          ...(n === 0 && { actual: { sowDirect: '2027-03-10' } }),
        }),
      ) as [Planting, Planting, Planting];
      const r = records([bed('Bed 1'), bed('Bed 2')], [made, ...toCome]);
      const wanted = wantedToMove(toCome[1] as Planting, r, '2027-03-12') as Wanted;
      expect(wanted.own).toEqual(toCome.map(({ id }) => id));
      return bedsFor(wanted, r, frost, '2027-03-12');
    };
    expect(found(300).map((c) => [c.bed.name, c.room])).toEqual([
      ['Bed 2', 'free'],
      ['Bed 1', 'full'],
    ]);
    // What is growing beside them now is no reason to wait for years.
    expect(found(100).find((c) => c.bed.name === 'Bed 1')).toMatchObject({
      suits: 'good',
      room: 'part',
      warnings: [],
    });
  });
});

describe('the beds for a crop', () => {
  it('are all there, by number, when nothing is in them', () => {
    const beds = [bed('Bed 10'), bed('Bed 2'), bed('Bed 1')];
    const found = choices('courgette', records(beds, []));
    expect(found.map((c) => c.bed.name)).toEqual(['Bed 1', 'Bed 2', 'Bed 10']);
    expect(found[0]).toMatchObject({
      suits: 'good',
      room: 'free',
      roomWords: 'Nothing in it.',
      goodWords: [],
      warnings: [],
    });
  });

  it('come last when the same family grew there a year ago', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const before = planting('kale', 'bed-1', 2026, {
      actual: { sowDirect: '2026-04-20', clear: '2026-12-01' },
    });
    const [first, second] = choices('calabrese', records(beds, [before]));
    expect(first?.bed.name).toBe('Bed 2');
    expect(second).toMatchObject({ suits: 'possible', room: 'free', repeat: 1 });
    expect(second?.warnings).toMatchObject([
      { id: 'rotation', level: 'caution', title: 'Its family was here lately' },
    ]);
    expect(second?.warnings[0]?.detail).toMatch(/brassicas/i);
  });

  it('do not count a plan that nobody carried out last year', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const never = planting('kale', 'bed-1', 2026);
    const [first] = choices('calabrese', records(beds, [never]));
    expect(first).toMatchObject({ bed: { name: 'Bed 1' }, suits: 'good', warnings: [] });
    const picked: Harvest = {
      ...meta(),
      plantingId: never.id,
      date: '2026-10-01',
      quantity: { kind: 'count', n: 6 },
    };
    const eaten = { ...records(beds, [never]), harvests: [picked] };
    expect(choices('calabrese', eaten).map((c) => c.suits)).toEqual(['good', 'possible']);
  });

  it('say when they are full, and with what', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const rhubarb = planting('rhubarb', 'bed-1', 2026, { plan: {}, actual: {} });
    const [free, full] = choices('courgette', records(beds, [rhubarb]));
    expect(free?.bed.name).toBe('Bed 2');
    expect(full).toMatchObject({
      suits: 'poor',
      room: 'full',
      roomWords: 'Taken by the rhubarb.',
    });
  });

  it('say when what is there will be gone in time', () => {
    const early = planting('radish', 'bed-1', 2027);
    const [only] = choices('winter-cabbage', records([bed('Bed 1')], [early]));
    expect(only).toMatchObject({ room: 'free', roomWords: 'Free by then, after the radishes.' });
  });

  it('can be waited for, until what is there is out', () => {
    const potatoes = planting('potato-first-early', 'bed-1', 2027);
    const [only] = choices('leek', records([bed('Bed 1')], [potatoes]));
    expect(only).toMatchObject({ suits: 'possible', room: 'later' });
    expect(only?.roomWords).toMatch(
      /^Free from about (early|mid|late) (Jul|Aug), after the first early potatoes\.$/,
    );
    // On a day that somebody chose, it cannot wait.
    const start = { from: '2027-03-10', to: '2027-03-10' };
    const [then] = choices('leek', records([bed('Bed 1')], [potatoes]), {
      start,
      methodId: 'direct-sow',
    });
    expect(then).toMatchObject({ suits: 'poor', room: 'full' });
    expect(then?.roomWords).toMatch(/^Taken by the first early potatoes until about /);
  });

  it('cannot be waited for when that takes until after the season', () => {
    // It is picked in the spring after next, which is no use to a crop for this summer.
    const broccoli = planting('purple-sprouting-broccoli', 'bed-1', 2027);
    const taken = /^Taken by the purple sprouting broccoli until about \w+ (Apr|May) 2028\.$/;
    for (const id of ['carrot', 'beetroot']) {
      const [only] = choices(id, records([bed('Bed 1')], [broccoli]));
      expect(only).toMatchObject({ suits: 'poor', room: 'full' });
      expect(only?.roomWords).toMatch(taken);
    }
    // A quick crop is out from between them before they need the room.
    const [lettuce] = choices('lettuce-loose-leaf', records([bed('Bed 1')], [broccoli]));
    expect(lettuce).toMatchObject({ suits: 'good', room: 'shared' });
    const start = { from: '2027-07-01', to: '2027-07-31' };
    const [july] = choices('carrot', records([bed('Bed 1')], [broccoli]), { start });
    expect(july?.roomWords).toMatch(taken);
  });

  it('are judged for the time that was asked for', () => {
    // Early beans are over by then, and in spring they were in the way.
    const beans = planting('broad-bean', 'bed-1', 2027);
    const asked = (from: string) =>
      choices('lettuce-loose-leaf', records([bed('Bed 1')], [beans]), {
        start: { from, to: from },
        methodId: 'direct-sow',
      })[0]?.room;
    expect(asked('2027-04-10')).toBe('full');
    expect(asked('2027-08-20')).toBe('free');
  });

  it('are judged for the season that it is wanted for, whatever its variety is best at', () => {
    // Beans that are meant for autumn, and garlic that is in the way of a sowing in spring alone.
    const variety = builtInCatalogue.variety('broad-bean', 'aquadulce-claudia');
    const garlic = planting('garlic', 'bed-1', 2026, { actual: { plantOut: '2026-10-20' } });
    const [spring, autumn] = [2027, 2028].map(
      (seasonYear) =>
        bedsFor(
          { crop: crop('broad-bean'), variety, seasonYear },
          records([bed('Bed 1')], [garlic]),
          frost,
          today,
        )[0],
    );
    expect(variety).toBeDefined();
    expect(spring?.roomWords).toMatch(/^Taken by the garlic until about /);
    expect(autumn?.roomWords).toBe('Free by then, after the garlic.');
  });

  it('can be shared when only part is taken', () => {
    const half = planting('garlic', 'bed-1', 2027, {
      plan: {},
      actual: {},
      region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    });
    const [only] = choices('beetroot', records([bed('Bed 1')], [half]));
    expect(only).toMatchObject({
      room: 'part',
      roomWords: 'Part of it is free, beside the garlic.',
    });
  });

  it('say how much room there is when that is not enough', () => {
    const most = planting('garlic', 'bed-1', 2027, {
      plan: {},
      actual: {},
      region: { type: 'rect', x: 0, y: 0, w: 240, h: 120 },
    });
    const r = records([bed('Bed 1')], [most]);
    expect(choices('beetroot', r)[0]).toMatchObject({
      suits: 'possible',
      room: 'little',
      roomWords: 'Only a little of it is free, beside the garlic.',
    });
    expect(choices('pumpkin', r)[0]?.roomWords).toMatch(/^Hardly room for one plant, beside/);
    // A few leeks have room enough, and a lot of them do not.
    expect(choices('leek', r, { plants: 10 })[0]).toMatchObject({ suits: 'good', room: 'part' });
    const many = choices('leek', r, { plants: 60 })[0];
    expect(many).toMatchObject({ suits: 'possible', room: 'little' });
    expect(many?.roomWords).toMatch(/^Room for \d\d of the 60, beside the garlic\.$/);
  });

  it('come first when they were manured for a hungry crop', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const r = records(beds, [], [manured('bed-2', '2026-11-10')]);
    const [first] = choices('courgette', r);
    expect(first?.bed.name).toBe('Bed 2');
    expect(first?.goodWords).toEqual(["Manured in Nov '26, which this hungry crop likes."]);
    // Roots fork in it.
    const found = choices('carrot', r);
    expect(found.map((c) => c.bed.name)).toEqual(['Bed 1', 'Bed 2']);
    expect(found[1]?.warnings.map((w) => w.id)).not.toEqual([]);
    expect(names(found, 'good')).toEqual(['Bed 1']);
  });

  it('come first when the crop does well after the last one', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const beans = planting('broad-bean', 'bed-2', 2026, {
      actual: { sowDirect: '2026-03-20', clear: '2026-08-10' },
    });
    const [first, second] = choices('kale', records(beds, [beans]));
    expect(first).toMatchObject({ suits: 'good', goodWords: ['Good after the broad beans.'] });
    expect(first?.bed.name).toBe('Bed 2');
    expect(second?.goodWords).toEqual([]);
  });
});

describe('a bed of a crop that it does well with', () => {
  const inPart = { region: { type: 'rect', x: 0, y: 0, w: 100, h: 120 } } as const;
  const [corned, empty, inUse] = [bed('Bed 1'), bed('Bed 2'), bed('Bed 3')];
  const corn = planting('sweetcorn', 'bed-1', 2027);

  it('is a good one, behind those that are empty and before those that are in use', () => {
    const kales = planting('kale', 'bed-3', 2027, { ...inPart, plan: {} });
    const found = choices(
      'climbing-french-bean',
      records([inUse, corned, empty], [{ ...kales, actual: { plantOut: '2027-02-01' } }, corn]),
    );
    expect(found.map(({ bed, room, suits }) => [bed.name, room, suits])).toEqual([
      ['Bed 2', 'free', 'good'],
      ['Bed 1', 'shared', 'good'],
      ['Bed 3', 'part', 'good'],
    ]);
    expect(found[1]).toMatchObject({
      isBest: false,
      roomWords: 'Among the sweetcorn.',
      goodWords: ['They climb the sweetcorn, so they need no canes.'],
      warnings: [],
    });
  });

  it('is one for the main crop too, with what is planned to be there', () => {
    const squash = planting('winter-squash', 'bed-1', 2027);
    const beans = planting('climbing-french-bean', 'bed-1', 2027, { plantCount: 12 });
    const words = (...there: Planting[]) => {
      const [choice] = choices('sweetcorn', records([corned], there));
      return [choice?.suits, choice?.room, choice?.roomWords, ...(choice?.goodWords ?? [])];
    };
    expect(words(squash)).toEqual([
      'good',
      'shared',
      'With the winter squashes, on the same ground.',
      'They do well together.',
    ]);
    expect(words(squash, beans)[2]).toBe(
      'With the winter squashes and the climbing French beans, on the same ground.',
    );
    // Leeks are in its way, whatever grows beside them. So are beans that would have to be fewer.
    expect(words(squash, planting('leek', 'bed-1', 2027))[1]).toBe('full');
    expect(words(planting('climbing-french-bean', 'bed-1', 2027))[1]).toBe('full');
  });

  it('says how many plants of a plan there is room for', () => {
    const beans = planting('climbing-french-bean', 'bed-2', 2027, { plantCount: 40 });
    const r = records([corned, empty], [corn, beans]);
    const found = bedsFor(wantedToMove(beans, r, today) as Wanted, r, frost, today);
    expect(found.find((c) => c.bed.name === 'Bed 1')).toMatchObject({
      suits: 'possible',
      room: 'little',
      roomWords: expect.stringMatching(/^Room for \d+ of the 40, among the sweetcorn\.$/),
      goodWords: ['They climb the sweetcorn, so they need no canes.'],
    });
  });

  it('is full for any other crop, and at a time when it would not do well', () => {
    const roomFor = (cropId: string, asked?: Parameters<typeof choices>[2]) =>
      choices(cropId, records([corned], [corn]), asked)[0]?.room;
    expect(roomFor('leek')).toBe('full');
    expect(roomFor('runner-bean')).toBe('full');
    const inMay = { from: '2027-05-20', to: '2027-05-20' };
    expect(roomFor('climbing-french-bean', { methodId: 'direct-sow', start: inMay })).toBe('full');
  });

  it('is judged by what grew there before, as any other', () => {
    const before = planting('runner-bean', 'bed-1', 2026, {
      plan: {},
      actual: { sowDirect: '2026-05-20', clear: '2026-10-20' },
    });
    const [choice] = choices('climbing-french-bean', records([corned], [corn, before]));
    expect(choice).toMatchObject({
      room: 'shared',
      suits: 'possible',
      warnings: [{ id: 'rotation' }],
    });
  });
});

describe('the best beds for a crop', () => {
  const best = (found: BedChoice[]) => found.filter((c) => c.isBest).map((c) => c.bed.name);
  const beds = [bed('Bed 1'), bed('Bed 2'), bed('Bed 3')];

  it('are all those that nothing puts before or behind each other', () => {
    expect(best(choices('courgette', records(beds, [])))).toEqual(['Bed 1', 'Bed 2', 'Bed 3']);
  });

  it('are fewer when something speaks for one of them', () => {
    const r = records(beds, [], [manured('bed-2', '2026-11-10')]);
    expect(best(choices('courgette', r))).toEqual(['Bed 2']);
  });

  it('are none when no bed suits it well', () => {
    const rhubarb = beds.map(({ id }) => planting('rhubarb', id, 2026, { plan: {}, actual: {} }));
    expect(best(choices('courgette', records(beds, rhubarb)))).toEqual([]);
    const kale = beds.map(({ id }) =>
      planting('kale', id, 2026, { actual: { sowDirect: '2026-04-20', clear: '2026-12-01' } }),
    );
    expect(best(choices('calabrese', records(beds, kale)))).toEqual([]);
  });
});

it('counts a small patch of the family as a word of advice', () => {
  const region = { type: 'rect', x: 260, y: 0, w: 40, h: 120 } as const;
  const actual = { plantOut: '2026-05-15', clear: '2026-10-01' };
  const beds = [testBed('Bed 1'), testBed('Bed 2')];
  const [first, second] = choices(
    'carrot',
    records(beds, [
      planting('parsley', 'Bed 1', 2026, { region, actual }),
      planting('parsley', 'Bed 2', 2026, { actual }),
    ]),
  );
  expect(first).toMatchObject({ bed: { name: 'Bed 1' }, suits: 'good', warnings: [] });
  expect(first?.noteWords).toMatch(
    /^The bed had the carrot family in 2026, but not as a main crop, so/,
  );
  expect(second?.warnings.map(({ id, level }) => [id, level])).toEqual([['rotation', 'caution']]);
  expect(second?.noteWords).toBeUndefined();
});

describe('trees and the beds for a crop', () => {
  const far = bed('Bed 2');
  const beds = [
    bed('Bed 1'),
    { ...far, shape: { type: 'rect' as const, x: 3000, y: 0, w: 300, h: 120 } },
  ];
  const among = (trees: Tree[], plantings: Planting[] = []) =>
    choices('courgette', { ...records(beds, plantings), trees });

  it('put one that they stand in behind the others, and never call it empty', () => {
    const found = among([tree('Apple tree', 60), tree('Plum tree', 240)]);
    expect(names(found, 'good')).toEqual(['Bed 2']);
    expect(names(found, 'possible')).toEqual(['Bed 1']);
    const [warning] = found[1]?.warnings ?? [];
    expect(warning).toMatchObject({ id: 'trees', level: 'caution', title: 'Trees stand in it' });
    expect(warning?.detail).toMatch(
      /^(Apple tree and Plum tree|Plum tree and Apple tree) take about \d+% of its water in summer\.$/,
    );
    expect(found[1]).toMatchObject({ room: 'free', roomWords: '' });
  });

  it('still say what grows there with them', () => {
    const garlic = planting('garlic', 'bed-1', 2027, {
      plan: {},
      region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    });
    const choice = among([tree('Apple tree', 60)], [garlic]).find((c) => c.bed.name === 'Bed 1');
    expect(choice?.roomWords).toBe('Part of it is free, beside the garlic.');
    expect(choice?.warnings[0]?.title).toBe('A tree stands in it');
  });

  it('count from outside the bed too, when their roots take much of its water', () => {
    // The trunk is a metre from the end of the bed, and most of the leaves are over it.
    const near = tree('Walnut tree', -100, { canopyRadiusCm: 400, heightCm: 700 });
    const [, second] = among([near]);
    expect(second).toMatchObject({
      suits: 'possible',
      roomWords: 'Nothing in it.',
      // So it stands in its shade as well.
      warnings: [
        { id: 'trees', title: 'Thirsty roots' },
        { id: 'sun', title: 'Part shade' },
      ],
    });
    expect(second?.warnings[0]?.detail).toMatch(/^Walnut tree takes about \d+% of its water/);
    // A small one takes too little to matter.
    expect(names(among([tree('Pear tree', -250)]), 'good')).toEqual(['Bed 1', 'Bed 2']);
  });

  it('ask for room round a young one', () => {
    const [, second] = among([tree('Apple tree', 60, { canopyRadiusCm: 5, heightCm: 40 })]);
    expect(second?.warnings).toMatchObject([
      { title: 'A tree stands in it', detail: 'Leave room for it to grow.' },
    ]);
  });
});

describe('the sun on the beds for a crop', () => {
  // High walls to the south, east and west of the first bed.
  const structures = [
    { x: -150, y: 170, w: 600, h: 20 },
    { x: -150, y: -300, w: 20, h: 470 },
    { x: 430, y: -300, w: 20, h: 470 },
  ].map((wall) => aStructure('shed', wall, 600));
  const beds = [
    bed('Bed 1'),
    { ...bed('Bed 2'), shape: { type: 'rect' as const, x: 3000, y: 0, w: 300, h: 120 } },
  ];
  const inShade = (cropId: string) => choices(cropId, { ...records(beds, []), structures });

  it('puts one with too little of it behind the others, and says how much it has', () => {
    const [best, second] = inShade('courgette');
    expect(best).toMatchObject({ bed: { name: 'Bed 2' }, suits: 'good', warnings: [] });
    expect(second).toMatchObject({ suits: 'possible', warnings: [{ id: 'sun' }] });
    expect(second?.warnings[0]?.detail).toMatch(/of sun on a clear day in June, and it likes 6 /);
  });
});

describe('what a bed is kept for', () => {
  const kept = (use: Bed['use'], trees: Tree[] = []) => {
    const r = { ...records([{ ...bed('Bed 1'), use }], []), trees };
    return (cropId: string, start?: string) =>
      choices(cropId, r, start ? { start: { from: start, to: start } } : {})[0];
  };

  it('leaves one for crops that stay to them', () => {
    const forCrop = kept('perennial');
    expect(forCrop('rhubarb')).toMatchObject({ suits: 'good', warnings: [] });
    expect(forCrop('courgette')).toMatchObject({
      suits: 'poor',
      warnings: [
        {
          id: 'kept',
          level: 'avoid',
          title: 'Kept for crops that stay',
          detail: 'You can change what it is for in its settings.',
        },
      ],
    });
  });

  it('leaves it to its trees, if any stand there', () => {
    const forCrop = kept('perennial', [tree('Apple tree', 60), tree('Plum tree', 240)]);
    for (const cropId of ['courgette', 'rhubarb']) {
      const choice = forCrop(cropId);
      expect(choice).toMatchObject({ suits: 'poor', roomWords: '' });
      expect(choice?.warnings.map((w) => w.title)).toEqual(['Kept for its trees']);
      expect(choice?.warnings[0]?.detail).toMatch(
        /tree take about \d+% of its water in summer\. You can change what it is for in its settings\.$/,
      );
    }
  });

  it('leaves out one for seedlings, and one that rests, for as long as it does', () => {
    expect(kept('nursery')('courgette')?.warnings).toMatchObject([{ title: 'Kept for seedlings' }]);
    const resting = kept('fallow');
    expect(resting('courgette')).toMatchObject({
      suits: 'poor',
      warnings: [{ title: 'Resting this year' }],
    });
    expect(resting('courgette', '2028-04-20')?.warnings).toEqual([]);
  });
});
