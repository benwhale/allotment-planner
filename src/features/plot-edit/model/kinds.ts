/**
 * What can be put on the plot, each at the size that it often has on an allotment here.
 *
 * Shed: 6 × 4 ft, which is all that some councils allow (Rushmoor, Haringey). Greenhouse: 6 × 8 ft.
 * Polytunnel: 8 × 15 ft, in the width that is sold for allotments (Harrod Horticultural). Water
 * butt: 210 litres, which are sold at 51 to 65 cm across.
 */
import { pivot, translate } from '@/domain/geometry';
import { areaWords, structureWords } from '@/domain/names';
import type {
  Area,
  Bed,
  Circle,
  ISODate,
  New,
  Polygon,
  Rect,
  Shape,
  Structure,
  Tree,
} from '@/domain/types';
import type { MapLayout } from '@/map';

const rect = (w: number, h: number): Rect => ({
  type: 'rect',
  x: Math.round(-w / 2),
  y: Math.round(-h / 2),
  w,
  h,
});
const round = (across: number): Circle => ({ type: 'circle', cx: 0, cy: 0, r: across / 2 });

// ── Areas and structures ─────────────────────────────────────────────────────

/** What something gets when it is put on the plot. */
type Placed = 'plotId' | 'name' | 'shape' | 'z';

/** An area or a structure by its kind, for a list of both: "area:hedge", "structure:stump". */
export type Sort = `area:${Area['kind']}` | `structure:${Structure['kind']}`;

export type SortKind = {
  word: string;
  /** About the point 0, 0. */
  shape: Shape;
  /** Whether it is always round, or never. Undefined when it can be drawn either way. */
  isRound?: boolean;
} & (
  | { kind: 'area'; fields: Omit<New<Area>, Placed> }
  | { kind: 'structure'; fields: Omit<New<Structure>, Placed> }
);

export function sortsFor(today: ISODate): Record<Sort, SortKind> {
  const area = (
    kind: Area['kind'],
    shape: Shape,
    more: Omit<Partial<New<Area>>, Placed> = {},
    isRound?: boolean,
  ): SortKind => ({
    kind: 'area',
    word: areaWords[kind],
    shape,
    fields: { kind, ...more },
    ...(isRound !== undefined && { isRound }),
  });
  const structure = (
    kind: Structure['kind'],
    shape: Shape,
    more: Omit<Partial<New<Structure>>, Placed> = {},
  ): SortKind => ({
    kind: 'structure',
    word: structureWords[kind],
    shape,
    fields: { kind, ...more },
    ...(kind !== 'other' && { isRound: shape.type === 'circle' }),
  });
  return {
    'area:path': area('path', rect(300, 60), { surface: 'woodchip' }),
    'area:grass': area('grass', rect(300, 200)),
    'area:pond': area('pond', round(150)),
    'area:hedge': area('hedge', rect(300, 60), { evergreen: false }),
    'area:fence': area('fence', rect(300, 10), {}, false),
    'area:other': area('other', rect(200, 200)),
    'structure:shed': structure('shed', rect(180, 120)),
    'structure:greenhouse': structure('greenhouse', rect(180, 240)),
    'structure:polytunnel': structure('polytunnel', rect(240, 460)),
    'structure:coldframe': structure('coldframe', rect(120, 60)),
    'structure:fruitcage': structure('fruitcage', rect(300, 240)),
    'structure:waterbutt': structure('waterbutt', round(60), {
      // Counted from empty until somebody says how full it is.
      butt: { capacityL: 210, levelL: 0, levelAt: today },
    }),
    'structure:tap': structure('tap', rect(40, 40)),
    'structure:compost': structure('compost', rect(100, 100)),
    'structure:bench': structure('bench', rect(150, 50)),
    'structure:gate': structure('gate', rect(100, 10)),
    'structure:stump': structure('stump', round(60)),
    'structure:other': structure('other', rect(100, 100)),
  };
}

/**
 * The shape of something that has become another kind of thing: its own, unless that kind is always
 * round or never is. Then it is one of the usual size, in the same place.
 */
export function shapeAs(shape: Shape, usual: Shape, isRound: boolean | undefined): Shape {
  if (isRound === undefined || isRound === (shape.type === 'circle')) return shape;
  const { x, y } = pivot(shape);
  return translate(usual, Math.round(x), Math.round(y));
}

// ── The list ─────────────────────────────────────────────────────────────────

/** Something to add. */
export type Kind = {
  /** Its word in the list. */
  label: string;
  /** What the first of them is called. */
  name: string;
  /** About the point 0, 0. */
  shape: Shape;
} & (
  | { kind: 'bed'; fields: Omit<New<Bed>, Placed> }
  | { kind: 'area'; fields: Omit<New<Area>, Placed> }
  | { kind: 'structure'; fields: Omit<New<Structure>, Placed> }
  | {
      kind: 'tree';
      shape: Circle;
      fields: Omit<New<Tree>, 'plotId' | 'name' | 'x' | 'y' | 'canopyRadiusCm'>;
    }
);

export interface KindGroup {
  title: string;
  kinds: Kind[];
}

/** 3 by 2.4 metres, with both arms as wide as most beds. */
const ell: Polygon = {
  type: 'polygon',
  points: [
    [-150, -120],
    [150, -120],
    [150, 0],
    [-30, 0],
    [-30, 120],
    [-150, 120],
  ],
};
/** One of its corners is out of place, which shows what it is for. */
const odd: Polygon = {
  type: 'polygon',
  points: [
    [-150, -60],
    [150, -60],
    [90, 60],
    [-150, 60],
  ],
};

/** The bed that most others are like: as large as they are, and the last one of those. */
export function usualBed(beds: readonly Bed[]): (Bed & { shape: Rect }) | undefined {
  const bySize = new Map<string, (Bed & { shape: Rect })[]>();
  for (const bed of beds) {
    const { shape } = bed;
    if (shape.type !== 'rect') continue;
    const key = [shape.w, shape.h, shape.rotationDeg ?? 0].join();
    bySize.set(key, [...(bySize.get(key) ?? []), { ...bed, shape }]);
  }
  const most = [...bySize.values()].sort((a, b) => b.length - a.length)[0];
  return most?.at(-1);
}

/** Everything that can be added, in the order in which a plot is usually drawn. */
export function kindsFor({ plot, beds }: MapLayout, today: ISODate): KindGroup[] {
  const usual = usualBed(beds);
  /** Made like the usual one, but empty and open. */
  const fields: Omit<New<Bed>, Placed> = {
    use: 'annual',
    soil: usual?.soil ?? plot.defaults.soil,
    soilDepthCm: usual?.soilDepthCm ?? null,
    raised: usual?.raised ?? false,
    ...(usual?.edging && { edging: usual.edging }),
    cover: 'open',
    mulch: 'none',
    exposure: usual?.exposure ?? 'normal',
    slope: usual?.slope ?? false,
  };
  const bed = (label: string, shape: Shape): Kind => ({
    kind: 'bed',
    label,
    name: 'Bed 1',
    shape,
    fields,
  });
  const { w, h, rotationDeg } = usual?.shape ?? rect(300, 120);
  const all = sortsFor(today);
  const sort = (id: Sort): Kind => {
    const { word, isRound: _, ...rest } = all[id];
    return { ...rest, label: word, name: word };
  };
  return [
    {
      title: 'Beds',
      kinds: [
        bed('Bed', { ...rect(w, h), ...(rotationDeg && { rotationDeg }) }),
        bed('L-shaped bed', ell),
        bed('Round bed', round(150)),
        bed('Odd-shaped bed', odd),
      ],
    },
    {
      title: 'Paths, grass and ponds',
      kinds: [sort('area:path'), sort('area:grass'), sort('area:pond')],
    },
    {
      title: 'Trees, hedges and fences',
      kinds: [
        {
          kind: 'tree',
          label: 'Tree',
          name: 'Tree',
          shape: round(300),
          fields: { heightCm: 300, evergreen: false },
        },
        sort('area:hedge'),
        sort('area:fence'),
        sort('structure:stump'),
      ],
    },
    {
      title: 'Sheds and covers',
      kinds: [
        sort('structure:shed'),
        sort('structure:greenhouse'),
        sort('structure:polytunnel'),
        sort('structure:coldframe'),
        sort('structure:fruitcage'),
      ],
    },
    {
      title: 'Water and compost',
      kinds: [sort('structure:waterbutt'), sort('structure:tap'), sort('structure:compost')],
    },
    {
      title: 'Anything else',
      kinds: [sort('structure:bench'), sort('structure:gate'), sort('structure:other')],
    },
  ];
}
