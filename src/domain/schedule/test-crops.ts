/**
 * Worked crops for tests, from docs/research/02 §10.3, with the dates that the engine needs. They
 * are not the app's crop data, which lives in src/data/crops.
 */
import { addDays } from '../dates';
import type { Crop, CropMethod, FrostDates, New, Planting, WeatherDay } from '../types';
import { methodOf } from './crop';
import { type Plan, resolveMethod } from './resolve';

type Essentials = Pick<
  Crop,
  'id' | 'name' | 'rotationGroup' | 'glyph' | 'methods' | 'daysToMaturity' | 'spacing' | 'harvest'
> &
  Partial<Crop>;

export const aCrop = (over: Essentials): Crop => ({
  aliases: [],
  family: 'other',
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  colour: 'green',
  maturityFrom: 'sow',
  height: { cm: 40, needsSupport: false },
  spreadCm: 30,
  water: {
    need: 'medium',
    kc: [0.5, 1, 0.8],
    stageDays: [20, 30, 40, 20],
    rootDepthCm: 40,
    depletionP: 0.4,
    criticalStages: [],
  },
  feed: 'moderate',
  manure: 'ok',
  sun: 'full',
  goodAfter: [],
  goodBefore: [],
  problems: [],
  protection: [],
  care: [],
  varieties: [],
  notes: '',
  sources: [],
  quality: 'unreviewed',
  ...over,
});

const spring: Pick<CropMethod, 'anchor' | 'frostShift'> = {
  anchor: 'last-frost',
  frostShift: 'with-frost',
};

export const tomato = aCrop({
  id: 'tomato',
  name: 'Tomato (outdoor)',
  rotationGroup: 'solanaceae',
  glyph: 'tomato',
  hardiness: 'tender',
  methods: [
    {
      ...spring,
      id: 'indoor-sow',
      label: 'Sow indoors, plant out',
      sowWeeks: [-8, -6],
      weeksToTransplant: 8,
      hardenOffDays: 14,
      plantOutWeeks: [1, 3],
    },
  ],
  maturityFrom: 'transplant',
  daysToMaturity: [60, 85],
  harvest: { style: 'pick-over', durationDays: 90, readyWhen: 'Fruit is fully coloured' },
  spacing: { inRowCm: 50, betweenRowCm: 75 },
  spreadCm: 50,
  care: [{ name: 'Stake the tomatoes', afterStage: 'plantOut', offsetDays: 0 }],
});

export const firstEarlyPotato = aCrop({
  id: 'potato-first-early',
  name: 'Potato (first early)',
  rotationGroup: 'solanaceae',
  glyph: 'potato',
  hardiness: 'half-hardy',
  methods: [
    { ...spring, id: 'tubers', label: 'Plant tubers', sowWeeks: [-7, -5], minSoilTempC: 7 },
  ],
  daysToMaturity: [84, 100],
  harvest: { style: 'once', durationDays: 14 },
  spacing: { inRowCm: 30, betweenRowCm: 60 },
  care: [
    { name: 'Chit the seed potatoes', afterStage: 'plantOut', offsetDays: -35 },
    { name: 'Earth up the potatoes', afterStage: 'plantOut', offsetDays: 35 },
  ],
});

export const leek = aCrop({
  id: 'leek',
  name: 'Leek',
  rotationGroup: 'allium',
  glyph: 'leek',
  methods: [
    {
      ...spring,
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      sowWeeks: [-13, -2],
      weeksToTransplant: 10,
      hardenOffDays: 7,
      plantOutWeeks: [2, 9],
    },
    {
      ...spring,
      id: 'direct-sow',
      label: 'Sow in a seedbed, plant out',
      sowWeeks: [-9, -4],
      weeksToTransplant: 12,
    },
  ],
  daysToMaturity: [170, 210],
  harvest: { style: 'stand', durationDays: 120 },
  spacing: { inRowCm: 15, betweenRowCm: 30 },
  protection: [{ type: 'mesh', why: 'Keeps leaf miner and leek moth off' }],
});

export const lettuce = aCrop({
  id: 'lettuce',
  name: 'Lettuce (hearting)',
  rotationGroup: 'flexible',
  glyph: 'salad',
  methods: [
    {
      ...spring,
      id: 'direct-sow',
      label: 'Sow direct',
      sowWeeks: [-7, 11],
      minSoilTempC: 5,
      lastSowWeeks: -10,
    },
    {
      ...spring,
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      sowWeeks: [-13, 11],
      weeksToTransplant: 4,
      hardenOffDays: 7,
      plantOutWeeks: [-7, 15],
      lastSowWeeks: -10,
    },
  ],
  daysToMaturity: [70, 98],
  harvest: { style: 'once', durationDays: 14 },
  spacing: { inRowCm: 30, betweenRowCm: 30 },
  succession: { intervalDays: 14, maxSowings: 12 },
});

export const parsnip = aCrop({
  id: 'parsnip',
  name: 'Parsnip',
  rotationGroup: 'umbellifer',
  glyph: 'root',
  methods: [
    { ...spring, id: 'direct-sow', label: 'Sow direct', sowWeeks: [-10, -2], minSoilTempC: 7 },
  ],
  daysToMaturity: [150, 200],
  harvest: { style: 'stand', durationDays: 120 },
  spacing: { inRowCm: 15, betweenRowCm: 30 },
});

export const garlic = aCrop({
  id: 'garlic',
  name: 'Garlic',
  rotationGroup: 'allium',
  glyph: 'allium',
  methods: [
    {
      id: 'autumn-sets',
      label: 'Plant cloves',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['10-15', '12-15'],
      harvestDates: ['06-10', '07-15'],
    },
    {
      id: 'sets',
      label: 'Plant cloves in spring',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['02-01', '03-15'],
      harvestDates: ['07-15', '08-20'],
    },
  ],
  daysToMaturity: [230, 260],
  harvest: { style: 'store', durationDays: 14 },
  spacing: { inRowCm: 15, betweenRowCm: 30 },
});

export const runnerBean = aCrop({
  id: 'runner-bean',
  name: 'Runner bean',
  rotationGroup: 'legume',
  glyph: 'legume-climbing',
  hardiness: 'tender',
  methods: [
    {
      ...spring,
      id: 'direct-sow',
      label: 'Sow direct',
      sowWeeks: [0, 5],
      minSoilTempC: 12,
    },
  ],
  daysToMaturity: [80, 90],
  harvest: { style: 'pick-over', durationDays: 60 },
  spacing: { inRowCm: 20, betweenRowCm: 60 },
});

export const sproutingBroccoli = aCrop({
  id: 'purple-sprouting-broccoli',
  name: 'Purple sprouting broccoli',
  rotationGroup: 'brassica',
  glyph: 'brassica',
  methods: [
    {
      ...spring,
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      sowWeeks: [-4, 5],
      weeksToTransplant: 6,
      plantOutWeeks: [2, 11],
      harvestDates: ['02-15', '04-30'],
    },
  ],
  daysToMaturity: [270, 330],
  harvest: { style: 'pick-over', durationDays: 45 },
  spacing: { inRowCm: 60, betweenRowCm: 60 },
});

export const kale = aCrop({
  id: 'kale',
  name: 'Kale',
  rotationGroup: 'brassica',
  glyph: 'brassica',
  methods: [
    {
      ...spring,
      id: 'indoor-sow',
      label: 'Sow in modules, plant out',
      sowWeeks: [-3, 4],
      weeksToTransplant: 5,
      plantOutWeeks: [2, 10],
      harvestDates: ['09-01', '04-15'],
    },
  ],
  daysToMaturity: [90, 150],
  harvest: { style: 'cut-and-come-again', durationDays: 200 },
  spacing: { inRowCm: 45, betweenRowCm: 60 },
});

export const rhubarb = aCrop({
  id: 'rhubarb',
  name: 'Rhubarb',
  rotationGroup: 'perennial',
  glyph: 'rhubarb',
  lifecycle: 'perennial',
  methods: [
    {
      id: 'crowns',
      label: 'Plant crowns',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['11-01', '03-31'],
    },
  ],
  daysToMaturity: [365, 500],
  harvest: { style: 'cut-and-come-again', durationDays: 100 },
  spacing: { inRowCm: 90, betweenRowCm: 90 },
  spreadCm: 100,
  perennial: {
    harvestWindows: [['04-01', '07-15']],
    yearsToFirstHarvest: 1,
    yearlyCare: [{ name: 'Mulch the rhubarb', window: ['11-15', '02-28'], note: 'Off the crown' }],
  },
});

export const apple = aCrop({
  id: 'apple',
  name: 'Apple',
  category: 'fruit',
  rotationGroup: 'perennial',
  glyph: 'tree',
  lifecycle: 'perennial',
  methods: [
    {
      id: 'bare-root',
      label: 'Plant a bare-root tree',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['11-01', '03-15'],
    },
  ],
  daysToMaturity: [700, 1100],
  harvest: { style: 'store', durationDays: 40 },
  spacing: { inRowCm: 360, betweenRowCm: 360 },
  perennial: {
    harvestWindows: [['09-01', '10-20']],
    yearsToFirstHarvest: 2,
    yearlyCare: [
      { name: 'Winter-prune the apple', window: ['11-15', '03-01'] },
      { name: 'Thin the fruit', window: ['06-25', '07-15'] },
    ],
  },
});

export const strawberry = aCrop({
  id: 'strawberry',
  name: 'Strawberry',
  category: 'fruit',
  rotationGroup: 'perennial',
  glyph: 'strawberry',
  lifecycle: 'perennial',
  methods: [
    {
      id: 'autumn-plants',
      label: 'Plant runners',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['08-01', '09-30'],
    },
  ],
  daysToMaturity: [270, 300],
  harvest: { style: 'pick-over', durationDays: 28 },
  spacing: { inRowCm: 40, betweenRowCm: 75 },
  perennial: { harvestWindows: [['06-05', '07-10']], yearsToFirstHarvest: 1, yearlyCare: [] },
});

export const rye = aCrop({
  id: 'grazing-rye',
  name: 'Grazing rye',
  category: 'green-manure',
  rotationGroup: 'green-manure',
  glyph: 'green-manure',
  methods: [
    {
      id: 'autumn-direct-sow',
      label: 'Sow direct',
      anchor: 'fixed',
      frostShift: 'none',
      sowDates: ['08-15', '10-31'],
      harvestDates: ['03-01', '04-15'],
    },
  ],
  daysToMaturity: [120, 180],
  harvest: { style: 'once', durationDays: 0 },
  spacing: { inRowCm: 5, betweenRowCm: 15 },
});

export const phacelia = aCrop({
  id: 'phacelia',
  name: 'Phacelia',
  category: 'green-manure',
  rotationGroup: 'green-manure',
  glyph: 'green-manure',
  methods: [{ ...spring, id: 'direct-sow', label: 'Sow direct', sowWeeks: [-5, 15] }],
  daysToMaturity: [60, 90],
  harvest: { style: 'once', durationDays: 0 },
  spacing: { inRowCm: 5, betweenRowCm: 15 },
});

export const allCrops = [
  tomato,
  firstEarlyPotato,
  leek,
  lettuce,
  parsnip,
  garlic,
  runnerBean,
  sproutingBroccoli,
  kale,
  rhubarb,
  strawberry,
  phacelia,
  rye,
];

/** A made-up inland plot: safe from ground frost on 15 May. */
export const frost: FrostDates = {
  lastMedian: '2027-04-25',
  lastSafe: '2027-05-05',
  lastGrassSafe: '2027-05-15',
  firstSafe: '2027-10-15',
  firstMedian: '2027-11-15',
  source: 'computed',
  years: 30,
};

/** A plot whose last frost comes this many days later than `frost`, and its first as much earlier. */
export const colder = (days: number): FrostDates => ({
  ...frost,
  lastMedian: addDays(frost.lastMedian, days),
  lastSafe: addDays(frost.lastSafe, days),
  lastGrassSafe: addDays(frost.lastGrassSafe, days),
  firstSafe: addDays(frost.firstSafe, -days),
  firstMedian: addDays(frost.firstMedian, -days),
});

export type TestPlanting = New<Planting> & { id: string };

/** A planting on the crop's full calendar for a year, unless `plan` says otherwise. */
export function aPlanting(
  crop: Crop,
  over: Partial<New<Planting>> = {},
  year = 2027,
): TestPlanting {
  const methodId = over.methodId ?? (crop.methods[0] as CropMethod).id;
  const plan: Plan = resolveMethod({ crop, method: methodOf(crop, methodId) }, frost, year);
  return {
    id: 'p1',
    plotId: 'plot',
    bedId: 'bed',
    cropId: crop.id,
    methodId,
    layout: 'rows',
    seasonYear: year,
    plan,
    actual: {},
    seed: 1,
    ...over,
  };
}

export const aDay = (date: string, over: Partial<WeatherDay> = {}): WeatherDay => ({
  key: `0,0:${date}`,
  date,
  kind: 'observed',
  rainMm: 0,
  et0Mm: 2,
  tMinC: 8,
  tMaxC: 16,
  fetchedAt: 0,
  ...over,
});
