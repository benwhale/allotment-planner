import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../data/crops';
import {
  AreaSchema,
  CropSchema,
  GrowItemSchema,
  ObservationSchema,
  PlantingSchema,
  PlotSchema,
  SeedPacketSchema,
  StructureSchema,
  TreeSchema,
  VarietySchema,
} from './types';

const row = { id: 'a', createdAt: 1, updatedAt: 1, deletedAt: null, rev: 1 };
const problems = (result: { error?: { issues: { message: string }[] } }) =>
  result.error?.issues.map((i) => i.message) ?? [];

describe('an observation', () => {
  const seen = { ...row, plantingId: 'p', date: '2027-07-20' };

  it('may say that a milestone has not come yet, or how much of the crop shows it', () => {
    for (const extra of [
      { milestone: 'silking', notYet: true },
      { milestone: 'tops-falling', extent: 'half' },
      { milestone: 'bud-burst' },
      { readiness: 'nearly' },
    ]) {
      expect(problems(ObservationSchema.safeParse({ ...seen, ...extra }))).toEqual([]);
    }
  });

  it('must name the milestone it is about', () => {
    const vague = ['Say which milestone this is about'];
    expect(problems(ObservationSchema.safeParse({ ...seen, notes: 'No', notYet: true }))).toEqual(
      vague,
    );
    expect(
      problems(ObservationSchema.safeParse({ ...seen, vigour: 'ahead', extent: 'some' })),
    ).toEqual(vague);
  });

  it('cannot be both absent and showing', () => {
    const both = { ...seen, milestone: 'silking', notYet: true, extent: 'some' };
    expect(problems(ObservationSchema.safeParse(both))).toHaveLength(1);
  });
});

it('anything on the map can be locked in its place', () => {
  const place = { ...row, plotId: 'p', locked: true };
  const shape = { type: 'circle', cx: 0, cy: 0, r: 30 };
  const area = { ...place, shape, z: 0, kind: 'hedge' };
  const structure = { ...place, name: 'Stump', shape, z: 0, kind: 'stump' };
  const size = { x: 0, y: 0, canopyRadiusCm: 100, heightCm: 300 };
  const tree = { ...place, ...size, name: 'Apple', evergreen: false };
  expect(problems(AreaSchema.safeParse(area))).toEqual([]);
  expect(problems(StructureSchema.safeParse(structure))).toEqual([]);
  expect(problems(TreeSchema.safeParse(tree))).toEqual([]);
});

it('a water butt can say in which hour of the day its level was seen', () => {
  const shape = { type: 'circle', cx: 0, cy: 0, r: 30 };
  const seen = (butt: object) =>
    problems(
      StructureSchema.safeParse({
        ...row,
        plotId: 'p',
        name: 'Butt',
        shape,
        z: 0,
        kind: 'waterbutt',
        butt: { capacityL: 200, levelL: 100, levelAt: '2026-06-15', ...butt },
      }),
    );
  expect(seen({})).toEqual([]);
  expect(seen({ levelHour: 0 })).toEqual([]);
  expect(seen({ levelHour: 23 })).toEqual([]);
  expect(seen({ levelHour: 24 })).toHaveLength(1);
});

describe('a seed packet', () => {
  const packet = { ...row, cropId: 'leek', varietyName: 'Madeup' };

  it('is still valid as it was before stock was kept', () => {
    expect(problems(SeedPacketSchema.safeParse({ ...packet, quantity: 'about 300' }))).toEqual([]);
  });

  it('holds a rough amount or an exact count with its unit', () => {
    const rough = { ...packet, packedYear: 2025, amount: 'some', testedOn: '2027-02-01' };
    expect(problems(SeedPacketSchema.safeParse(rough))).toEqual([]);
    const exact = { ...packet, varietyId: 'madeup', count: 40, unit: 'sets' };
    expect(problems(SeedPacketSchema.safeParse(exact))).toEqual([]);
    expect(problems(SeedPacketSchema.safeParse({ ...packet, count: 40 }))).toEqual([
      'Say what is counted',
    ]);
  });
});

it('a crop can carry what harvest forecasts and the seed box need', () => {
  const [crop] = builtInCrops;
  if (!crop) throw new Error('No crops');
  const [method] = crop.methods;
  const fuller = {
    ...crop,
    methods: [{ ...method, pace: 'daylength', holdDaysMax: 0, lastPlantDate: '07-15' }],
    harvest: { ...crop.harvest, style: 'stand', keepsDays: 60, endsWith: ['bolting', 'frost'] },
    milestones: [
      {
        key: 'silking',
        label: 'Silks showing',
        daysToFirstHarvest: [18, 24],
        gddToFirstHarvest: [200, 260],
      },
    ],
    thermal: { baseC: 10, capC: 30, gddToMaturity: [800, 1000] },
    observeHeight: true,
    seedLifeYears: [1, 1],
  };
  expect(problems(CropSchema.safeParse(fuller))).toEqual([]);
});

it('a planting can grow among another one, on the same ground', () => {
  const planting = {
    ...row,
    plotId: 'p',
    bedId: 'b',
    cropId: 'climbing-french-bean',
    methodId: 'direct-sow',
    region: { type: 'rect', x: 0, y: 0, w: 240, h: 120 },
    layout: 'rows',
    seasonYear: 2027,
    plan: { sowDirect: { from: '2027-06-10', to: '2027-06-24' } },
    actual: {},
    seed: 1,
  };
  expect(problems(PlantingSchema.safeParse(planting))).toEqual([]);
  expect(problems(PlantingSchema.safeParse({ ...planting, hostId: 'sweetcorn-1' }))).toEqual([]);
  expect(PlantingSchema.safeParse({ ...planting, hostId: '' }).success).toBe(false);
});

it('a planting can say what holds it up, and a crop what suits it', () => {
  const { support } = PlantingSchema.shape;
  for (const kind of [undefined, 'wigwam', 'existing', 'none']) {
    expect(support.safeParse(kind).success).toBe(true);
  }
  expect(support.safeParse('scaffolding').success).toBe(false);
  const { supports, care } = CropSchema.shape;
  expect(supports.safeParse(['double-row', 'wigwam']).success).toBe(true);
  expect(supports.safeParse(['double-row', 'none']).success).toBe(false);
  const job = { name: 'Put up canes', afterStage: 'plantOut', offsetDays: -7, putsUpSupport: true };
  expect(care.safeParse([job]).success).toBe(true);
});

describe('a variety', () => {
  const beans = { id: 'aquadulce-claudia', name: 'Aquadulce Claudia' };
  const accepts = (methods: unknown) => VarietySchema.safeParse({ ...beans, methods }).success;

  it('can say which ways of growing suit it, and when', () => {
    expect(
      accepts([
        { id: 'autumn-direct-sow' },
        { id: 'direct-sow', sowWeeks: [-10.5, -6.5], secondBest: true },
        { id: 'sets', sowDates: ['11-15', '12-10'], lastSowDate: '12-20' },
      ]),
    ).toBe(true);
    expect(accepts(undefined)).toBe(true);
  });

  it('has at least one then, and leaves the rest to its crop', () => {
    expect(accepts([])).toBe(false);
    expect(accepts([{ id: 'broadcast' }])).toBe(false);
    expect(accepts([{ id: 'direct-sow', depthCm: 5 }])).toBe(false);
  });
});

it('a plot feeds from one to twelve people, if it says how many', () => {
  const accepts = (value: unknown) => PlotSchema.shape.household.safeParse(value).success;
  expect([undefined, 1, 12].every(accepts)).toBe(true);
  expect([0, 13, 2.5, null].some(accepts)).toBe(false);
});

describe('a crop on the grow list', () => {
  const item = { ...row, plotId: 'p', seasonYear: 2027, cropId: 'leek' };

  it('needs no bed, date or amount', () => {
    expect(problems(GrowItemSchema.safeParse(item))).toEqual([]);
  });

  it('can say when and how it is started: on a day, or some time in a month', () => {
    for (const start of [
      { from: '2027-03-14', to: '2027-03-14' },
      { from: '2027-04-01', to: '2027-04-30' },
    ]) {
      const dated = { ...item, start, methodId: 'plants', amount: 'little', succession: true };
      expect(problems(GrowItemSchema.safeParse(dated))).toEqual([]);
    }
    const backwards = { from: '2027-04-30', to: '2027-04-01' };
    expect(problems(GrowItemSchema.safeParse({ ...item, start: backwards }))).toEqual([
      'The last day comes before the first',
    ]);
    expect(GrowItemSchema.safeParse({ ...item, amount: 'plenty' }).success).toBe(false);
  });

  it('can have a number of plants, which is at least one and whole', () => {
    const accepts = (plants: unknown) => GrowItemSchema.safeParse({ ...item, plants }).success;
    expect([undefined, 1, 200].every(accepts)).toBe(true);
    expect([0, 2.5, 1000, null].some(accepts)).toBe(false);
  });

  it('can have a place in the draft of a season, as a part of a bed', () => {
    const problemsOf = (fields: object) =>
      problems(GrowItemSchema.safeParse({ ...item, ...fields }));
    const place = { seasonYear: 2027, bedId: 'b', from: 6, to: 9 };
    expect(problemsOf({ place })).toEqual([]);
    expect(problemsOf({ place: { ...place, from: 0, to: 12, kept: true } })).toEqual([]);
    expect(problemsOf({ mustHave: true, leftOut: 2027 })).toEqual([]);
    expect(problemsOf({ place: { ...place, to: 6 } })).toEqual(['The end comes before the start']);
    expect(problemsOf({ place: { ...place, to: 13 } })).toHaveLength(1);
    expect(problemsOf({ place: { ...place, from: 6.5 } })).toHaveLength(1);
  });
});

it('a planting can say which packet it came from, and which crop on the grow list', () => {
  expect(PlantingSchema.shape.seedPacketId.safeParse('packet-1').success).toBe(true);
  expect(PlantingSchema.shape.growItemId.safeParse('leeks-2027').success).toBe(true);
});

it("a planting can say which of its dates are the user's own", () => {
  const { pinned } = PlantingSchema.shape;
  const accepts = (value: unknown) => pinned.safeParse(value).success;
  // Plantings from before this field, and those that go by the engine alone.
  expect(accepts(undefined)).toBe(true);
  expect(accepts([])).toBe(true);
  expect(
    accepts([
      { stage: 'plantOut', sooner: 4, hardenDays: 3, start: '2027-03-06' },
      { stage: 'clear', sooner: 0 },
    ]),
  ).toBe(true);
  expect(accepts([{ stage: 'clear' }])).toBe(false);
  expect(accepts([{ stage: 'clear', sooner: -1 }])).toBe(false);
  // These follow the sowing and planting out.
  expect(accepts([{ stage: 'hardenOff', sooner: 0 }])).toBe(false);
  expect(accepts([{ stage: 'prickOut', sooner: 0 }])).toBe(false);
});
