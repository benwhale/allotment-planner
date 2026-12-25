/** Made-up crops, beds and plantings for domain tests. Real crop data lives in src/data/crops. */
import starterFile from '../../docs/starter-plot.json';
import { frostDates } from '../domain/frost';
import type { RotationContext } from '../domain/rotation';
import type { Amendment, Bed, Crop, Planting, ProblemLog } from '../domain/types';

let count = 0;
/** Rows are written a minute apart, as if by hand. */
const meta = () => ({
  id: `row-${++count}`,
  createdAt: count * 60_000,
  updatedAt: count * 60_000,
  deletedAt: null,
  rev: 1,
});

type CropBasics = Pick<Crop, 'id' | 'family' | 'rotationGroup'> & Partial<Crop>;

export const testCrop = (over: CropBasics): Crop => ({
  name: over.id.charAt(0).toUpperCase() + over.id.slice(1).replaceAll('-', ' '),
  aliases: [],
  category: 'veg',
  lifecycle: 'annual',
  hardiness: 'hardy',
  glyph: 'herb',
  colour: '#558833',
  methods: [
    {
      id: 'direct-sow',
      label: 'Sow direct',
      anchor: 'fixed',
      sowDates: ['04-01', '05-31'],
      frostShift: 'none',
    },
  ],
  daysToMaturity: [90, 120],
  maturityFrom: 'sow',
  harvest: { style: 'once', durationDays: 28 },
  spacing: { inRowCm: 15, betweenRowCm: 30 },
  height: { cm: 40, needsSupport: false },
  spreadCm: 20,
  water: {
    need: 'medium',
    kc: [0.7, 1.05, 0.95],
    stageDays: [20, 30, 40, 20],
    rootDepthCm: 50,
    depletionP: 0.35,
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

const all: Crop[] = [
  testCrop({
    id: 'purple-sprouting-broccoli',
    family: 'brassicaceae',
    rotationGroup: 'brassica',
    lifecycle: 'biennial',
    manure: 'wants',
    feed: 'heavy',
    limeBefore: true,
    ph: [6.5, 7.5],
  }),
  testCrop({
    id: 'cabbage',
    family: 'brassicaceae',
    rotationGroup: 'brassica',
    manure: 'wants',
    feed: 'heavy',
    limeBefore: true,
    ph: [6.5, 7.5],
    varieties: [{ id: 'kilaton', name: 'Kilaton', resistances: ['clubroot'] }],
  }),
  testCrop({ id: 'broad-bean', family: 'fabaceae', rotationGroup: 'legume' }),
  testCrop({
    id: 'leek',
    family: 'amaryllidaceae',
    rotationGroup: 'allium',
    manure: 'wants',
    ph: [6.5, 7.5],
  }),
  testCrop({ id: 'onion', family: 'amaryllidaceae', rotationGroup: 'allium' }),
  testCrop({
    id: 'garlic',
    family: 'amaryllidaceae',
    rotationGroup: 'allium',
    manure: 'avoid-fresh',
  }),
  testCrop({
    id: 'potato',
    family: 'solanaceae',
    rotationGroup: 'solanaceae',
    manure: 'wants',
    feed: 'heavy',
    glyph: 'potato',
    ph: [5, 6.5],
    methods: [
      {
        id: 'tubers',
        label: 'Plant tubers',
        anchor: 'last-frost',
        plantOutWeeks: [-6, -2],
        frostShift: 'with-frost',
      },
    ],
  }),
  testCrop({ id: 'tomato', family: 'solanaceae', rotationGroup: 'solanaceae', manure: 'wants' }),
  testCrop({
    id: 'carrot',
    family: 'apiaceae',
    rotationGroup: 'umbellifer',
    manure: 'avoid-fresh',
    feed: 'light',
  }),
  testCrop({
    id: 'parsnip',
    family: 'apiaceae',
    rotationGroup: 'umbellifer',
    manure: 'avoid-fresh',
    feed: 'light',
  }),
  testCrop({ id: 'beetroot', family: 'amaranthaceae', rotationGroup: 'chenopod' }),
  testCrop({ id: 'lettuce', family: 'asteraceae', rotationGroup: 'flexible', glyph: 'salad' }),
  testCrop({ id: 'sweetcorn', family: 'poaceae', rotationGroup: 'flexible', manure: 'wants' }),
  testCrop({
    id: 'courgette',
    family: 'cucurbitaceae',
    rotationGroup: 'cucurbit',
    manure: 'wants',
    feed: 'heavy',
  }),
  testCrop({
    id: 'rhubarb',
    family: 'polygonaceae',
    rotationGroup: 'perennial',
    lifecycle: 'perennial',
  }),
  testCrop({
    id: 'mustard',
    family: 'brassicaceae',
    rotationGroup: 'green-manure',
    category: 'green-manure',
  }),
  testCrop({
    id: 'crimson-clover',
    family: 'fabaceae',
    rotationGroup: 'green-manure',
    category: 'green-manure',
  }),
  testCrop({
    id: 'phacelia',
    family: 'boraginaceae',
    rotationGroup: 'green-manure',
    category: 'green-manure',
  }),
];

export const testCrops = (id: string): Crop | undefined => all.find((c) => c.id === id);
export const mustCrop = (id: string): Crop => {
  const crop = testCrops(id);
  if (!crop) throw new Error(`No test crop ${id}`);
  return crop;
};

export const testPlanting = (
  bedId: string | null,
  cropId: string,
  seasonYear: number,
  over: Partial<Planting> = {},
): Planting => ({
  ...meta(),
  plotId: 'plot',
  bedId,
  cropId,
  methodId: mustCrop(cropId).methods[0]?.id ?? 'direct-sow',
  layout: 'rows',
  seasonYear,
  plan: {},
  actual: {},
  seed: 1,
  ...over,
});

export const testAmendment = (
  bedId: string,
  kind: Amendment['kind'],
  date: string,
  over: Partial<Amendment> = {},
): Amendment => ({ ...meta(), bedId, kind, date, ...over });

export const testProblemLog = (
  date: string,
  problemId: string,
  over: Partial<ProblemLog> = {},
): ProblemLog => ({ ...meta(), date, problemId, title: problemId, severity: 2, ...over });

export const testBed = (id: string, over: Partial<Bed> = {}): Bed => ({
  ...meta(),
  id,
  plotId: 'plot',
  name: id,
  shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
  z: 0,
  use: 'annual',
  soil: 'loam',
  soilDepthCm: null,
  raised: false,
  cover: 'open',
  mulch: 'none',
  exposure: 'normal',
  slope: false,
  ...over,
});

/** The beds of docs/starter-plot.json. Their ids are their names. */
export const starterBeds = (): Bed[] =>
  starterFile.beds.map((bed) =>
    testBed(bed.name, {
      shape: bed.shape as Bed['shape'],
      use: 'use' in bed ? (bed.use as Bed['use']) : 'annual',
    }),
  );

/** What the rotation rules go by, on a day before any of the plans in the tests can be missed. */
export const testRotation = (
  plantings: readonly Planting[],
  over: Partial<RotationContext> = {},
): RotationContext => ({
  plantings,
  crops: testCrops,
  today: '2015-01-01',
  frost: frostDates(null, undefined, 2015),
  beds: [],
  harvests: [],
  ...over,
});
