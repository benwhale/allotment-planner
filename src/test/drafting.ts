/** A made-up plot and grow list, for tests of "Draft my plan". */
import starter from '../../docs/starter-plot.json';
import { builtInCatalogue } from '../data/crops';
import { yearOf } from '../domain/dates';
import type { PlotRecords } from '../domain/grow-list/beds';
import { nextPlan, referenceFrost } from '../domain/schedule';
import {
  type Draft,
  type DraftInput,
  drafting,
  type Place,
  type ProposeOptions,
  withPlaces,
} from '../domain/suggest';
import type {
  Area,
  Crop,
  CropMethod,
  GrowItem,
  ISODate,
  Planting,
  Rect,
  Structure,
  Tree,
} from '../domain/types';
import { starterBeds, testAmendment, testBed } from './growing';

export const SEASON = 2027;
export const TODAY = '2026-12-25';
export const frost = referenceFrost(SEASON);

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const ofPlot = { ...meta, plotId: 'plot' };

export function crop(id: string): Crop {
  const found = builtInCatalogue.crop(id);
  if (!found) throw new Error(`There is no crop ${id}`);
  return found;
}

type Item = string | [cropId: string, over: Partial<GrowItem>];

/** What is on the grow list. Each has the id of its crop. */
export const list = (...items: Item[]): GrowItem[] =>
  items.map((item) => {
    const [cropId, over] = typeof item === 'string' ? [item, {}] : item;
    return { ...ofPlot, id: cropId, cropId, seasonYear: SEASON, ...over };
  });

/** Where the draft of the season has a crop of the list. */
export const at = (bedId: string, from: number, to: number, over: Partial<Place> = {}) => ({
  place: { seasonYear: SEASON, bedId, from, to, ...over },
});

/** Something that is in a bed since a day, or has a year only, as from before the app. */
export function planting(cropId: string, bedId: string, over: Partial<Planting> = {}): Planting {
  const [method] = crop(cropId).methods as [CropMethod, ...CropMethod[]];
  return {
    ...ofPlot,
    id: `${cropId} in ${bedId}`,
    bedId,
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear: SEASON - 1,
    plan: {},
    actual: {},
    seed: 1,
    ...over,
  };
}

/** It grew in a bed in a year, and has gone since. */
export const grew = (cropId: string, bedId: string, year = SEASON - 1): Planting =>
  planting(cropId, bedId, {
    id: `${cropId} in ${bedId} in ${year}`,
    seasonYear: year,
    actual: { clear: `${year}-10-31` },
  });

/** It is planned for a bed, as if by hand. */
export function planned(
  cropId: string,
  bedId: string,
  start: ISODate,
  over: Partial<Planting> = {},
): Planting {
  const [method] = crop(cropId).methods as [CropMethod, ...CropMethod[]];
  const plan = nextPlan({ crop: crop(cropId), method }, frost, start);
  return planting(cropId, bedId, { plan, seasonYear: yearOf(start), ...over });
}

/** An apple tree of two metres to either side. */
export const aTree = (x: number, y: number): Tree => ({
  ...ofPlot,
  id: `tree at ${x} ${y}`,
  name: 'Apple tree',
  cropId: 'apple',
  x,
  y,
  canopyRadiusCm: 200,
  heightCm: 350,
  evergreen: false,
});

export const aStructure = (
  kind: Structure['kind'],
  at: Omit<Rect, 'type'>,
  heightCm = 100,
): Structure => ({
  ...ofPlot,
  id: `${kind} at ${at.x} ${at.y}`,
  name: kind,
  kind,
  shape: { type: 'rect', ...at },
  z: 0,
  heightCm,
});

/** Two beds of three metres by 1.2 side by side, in full sun, with nothing on record. */
export const plot = (over: Partial<PlotRecords> = {}): PlotRecords => ({
  plot: { northBearingDeg: 0 },
  trees: [],
  areas: [],
  structures: [],
  beds: [
    testBed('Bed 1'),
    testBed('Bed 2', { shape: { type: 'rect', x: 400, y: 0, w: 300, h: 120 } }),
  ],
  plantings: [],
  harvests: [],
  amendments: [],
  problemLogs: [],
  crop: builtInCatalogue.crop,
  variety: builtInCatalogue.variety,
  ...over,
});

/**
 * The plot of docs/starter-plot.json in winter: parsnips and leeks stand until about March and
 * sprouting broccoli until about May. Two beds were manured in November, and nobody knows what grew
 * in most of the others.
 */
export const starterPlot = (): PlotRecords =>
  plot({
    plot: starter.plot,
    beds: starterBeds(),
    trees: starter.trees.map(
      (tree, i): Tree => ({
        ...ofPlot,
        id: `tree-${i}`,
        evergreen: false,
        ...tree,
      }),
    ),
    areas: starter.areas.map((area, i) => ({ ...ofPlot, id: `area-${i}`, z: 0, ...area }) as Area),
    structures: starter.structures.map(
      (one, i) => ({ ...ofPlot, id: `structure-${i}`, z: 0, ...one }) as Structure,
    ),
    plantings: [
      planting('parsnip', 'Bed 1', { actual: { sowDirect: '2026-04-05' } }),
      planting('leek', 'Bed 8', { actual: { sowDirect: '2026-04-05', plantOut: '2026-06-20' } }),
      planting('purple-sprouting-broccoli', 'Bed 6', {
        methodId: 'indoor-sow',
        actual: { sowIndoors: '2026-04-20', plantOut: '2026-06-25' },
      }),
    ],
    amendments: [
      testAmendment('Bed 4', 'manure', '2026-11-08'),
      testAmendment('Bed 5', 'manure', '2026-11-08'),
    ],
  });

/** What a draft is made from, for a list in a plot. */
export const inputFor = (
  items: readonly GrowItem[],
  records: PlotRecords,
  over: Partial<DraftInput> = {},
): DraftInput => ({ items, records, season: SEASON, frost, today: TODAY, ...over });

/** The grow list with the places that the draft proposes. */
export const proposed = (input: DraftInput, options?: ProposeOptions): GrowItem[] =>
  withPlaces(input.items, drafting(input).propose(options));

/** The draft that a proposal comes to. */
export const drafted = (input: DraftInput, options?: ProposeOptions): Draft =>
  drafting({ ...input, items: proposed(input, options) }).draft;

/** Every crop in its bed. */
export const placements = ({ beds }: Draft) => beds.flatMap((bed) => bed.placements);

/** The beds that the crops went in, by the id of the crop. */
export const bedsOf = (draft: Draft): Record<string, string> =>
  Object.fromEntries(placements(draft).map(({ item, bed }) => [item.id, bed.name]));
