/** A plot far busier than a real one, to check that the map stays fast: 60 beds and 400 plants. */
import type { Bed, GlyphKey, SyncMeta } from '../../domain/types';
import type { BedLook, MapLayout, PlantLook } from '../types';

const COLS = 6;
const ROWS = 10;
const BED = { w: 130, h: 150 };
const PATH = 30;
export const STRESS_BEDS = COLS * ROWS;
export const STRESS_PLANTS = 400;

const meta = (id: string): SyncMeta => ({
  id,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 0,
});

const crops: { name: string; glyph: GlyphKey; colour: string }[] = [
  { name: 'Lettuce', glyph: 'salad', colour: 'var(--map-canopy)' },
  { name: 'Leek', glyph: 'leek', colour: 'var(--rot-legume)' },
  { name: 'Cabbage', glyph: 'brassica', colour: 'var(--map-grass-shade)' },
  { name: 'Carrot', glyph: 'root', colour: 'var(--rot-umbellifer)' },
  { name: 'Beetroot', glyph: 'beet', colour: 'var(--rot-allium)' },
];
/** From wet to dry. A bed has a mark on the map when it needs water. */
const waters: BedLook[] = [
  { moisture: 'wet' },
  { moisture: 'fine' },
  { moisture: 'soon', needsWater: 'soon' },
  { moisture: 'today', needsWater: 'today' },
];

export function stressScene(): {
  layout: MapLayout;
  plants: PlantLook[];
  bedLooks: Record<string, BedLook>;
} {
  const beds: Bed[] = Array.from({ length: STRESS_BEDS }, (_, i) => ({
    ...meta(`bed-${i}`),
    plotId: 'stress',
    name: `Bed ${i + 1}`,
    shape: {
      type: 'rect',
      x: PATH + (i % COLS) * (BED.w + PATH),
      y: PATH + Math.floor(i / COLS) * (BED.h + PATH),
      ...BED,
    },
    z: i,
    use: 'annual',
    soil: 'loam',
    soilDepthCm: null,
    raised: i % 3 === 0,
    cover: 'open',
    mulch: 'none',
    exposure: 'normal',
    slope: false,
  }));
  const plants = beds.map((bed, i): PlantLook => {
    const crop = crops[i % crops.length] as (typeof crops)[number];
    // 400 plants over 60 beds: 7 in some, 6 in the rest.
    const count =
      Math.floor(((i + 1) * STRESS_PLANTS) / STRESS_BEDS) -
      Math.floor((i * STRESS_PLANTS) / STRESS_BEDS);
    return {
      plantingId: `planting-${i}`,
      bedId: bed.id,
      cropName: crop.name,
      glyph: crop.glyph,
      colour: crop.colour,
      positions: Array.from({ length: count }, (_, n) => ({
        x: 28 + (n % 3) * 37,
        y: 26 + Math.floor(n / 3) * 48,
        row: Math.floor(n / 3),
      })),
      plantCm: 36,
      spreadCm: 36,
      stage: 3,
      seed: i,
    };
  });
  return {
    layout: {
      plot: {
        ...meta('stress'),
        name: 'the stress test',
        widthCm: PATH + COLS * (BED.w + PATH),
        heightCm: PATH + ROWS * (BED.h + PATH),
        northBearingDeg: 0,
        ground: 'grass',
        defaults: { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 12 },
      },
      areas: [],
      beds,
      trees: Array.from({ length: 6 }, (_, i) => ({
        ...meta(`tree-${i}`),
        plotId: 'stress',
        name: `Tree ${i + 1}`,
        x: 180 + (i % 3) * 320,
        y: 200 + Math.floor(i / 3) * 900,
        canopyRadiusCm: 110,
        heightCm: 300,
        evergreen: false,
      })),
      structures: [],
    },
    plants,
    bedLooks: Object.fromEntries(
      beds.map((b, i) => [b.id, { ...waters[i % 4], manured: i % 5 === 0 }]),
    ),
  };
}
