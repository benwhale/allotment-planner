/** What a new plot can start from. The beds are of the sizes that most plots have. */
import type { Bed, New, Rect } from '@/domain/types';

export type TemplateId = 'starter' | 'half' | 'full' | 'empty';

/** Where the beds are, and how large the plot is. The rest of a bed is the same for all of them. */
export interface Template {
  id: Exclude<TemplateId, 'starter'>;
  title: string;
  detail: string;
  widthCm: number;
  heightCm: number;
  beds: Rect[];
}

/** A stride wide enough for a barrow, and beds that can be reached into from both sides. */
const PATH_CM = 60;
const BED_CM = 120;
const EDGE_CM = 50;
/** For a shed, compost and a seat, which are added on the map. */
const ROOM_CM = 500;

function bedsOn(widthCm: number, heightCm: number, columns: number): Rect[] {
  const w = (widthCm - EDGE_CM * 2 - PATH_CM * (columns - 1)) / columns;
  const rows = Math.floor((heightCm - ROOM_CM - EDGE_CM + PATH_CM) / (BED_CM + PATH_CM));
  return Array.from({ length: rows * columns }, (_, i): Rect => {
    const [row, column] = [Math.floor(i / columns), i % columns];
    return {
      type: 'rect',
      x: EDGE_CM + column * (w + PATH_CM),
      y: ROOM_CM + row * (BED_CM + PATH_CM),
      w,
      h: BED_CM,
    };
  });
}

const half = bedsOn(500, 2500, 1);
const full = bedsOn(1000, 2500, 2);

export const templates: readonly Template[] = [
  {
    id: 'half',
    title: 'A half plot',
    detail: `5 × 25 m, with ${half.length} beds and room for a shed`,
    widthCm: 500,
    heightCm: 2500,
    beds: half,
  },
  {
    id: 'full',
    title: 'A full plot',
    detail: `10 × 25 m, with ${full.length} beds and room for a shed`,
    widthCm: 1000,
    heightCm: 2500,
    beds: full,
  },
  {
    id: 'empty',
    title: 'An empty plot',
    detail: '10 × 10 m of grass. You say how large it is, and add the beds.',
    widthCm: 1000,
    heightCm: 1000,
    beds: [],
  },
];

/** The beds of a template as records. */
export const bedsOf = ({ beds }: Template, plotId: string, soil: Bed['soil']): New<Bed>[] =>
  beds.map((shape, z) => ({
    plotId,
    name: `Bed ${z + 1}`,
    shape,
    z,
    use: 'annual',
    soil,
    soilDepthCm: null,
    raised: false,
    cover: 'open',
    mulch: 'none',
    exposure: 'normal',
    slope: false,
  }));
