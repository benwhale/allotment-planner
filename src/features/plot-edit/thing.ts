/** Beds, trees, structures and areas as one sort of thing: something with a place and a size. */
import { areaShade, structureShade } from '@/data/tables/shade';
import { bounds, rotationOf, unrotatedBounds } from '@/domain/geometry';
import { nameOf } from '@/domain/names';
import type { Area, Bed, Shape, Structure, Tree } from '@/domain/types';
import { isBackground, type MapLayout, type MapTarget, shapeOf } from '@/map';
import { formOf } from './model/form';
import { type Sort, sorts } from './model/kinds';
import type { Footing, Ground } from './model/place';
import type { Mark } from './model/shape';
import type { Lines, Neighbour } from './model/snapping';

export interface Thing {
  target: MapTarget;
  record: Bed | Tree | Structure | Area;
  name: string;
  shape: Shape;
  /** Something that other things lie on, such as a path. */
  isGround: boolean;
}

export const tables = {
  bed: 'beds',
  tree: 'trees',
  structure: 'structures',
  area: 'areas',
} as const satisfies Record<MapTarget['kind'], keyof MapLayout>;

const kinds = ['bed', 'tree', 'structure', 'area'] as const;

export function thingOf(layout: MapLayout, target: MapTarget | null): Thing | null {
  if (!target) return null;
  const record = layout[tables[target.kind]].find((row) => row.id === target.id);
  const shape = shapeOf(layout, target);
  if (!record || !shape) return null;
  const isGround = target.kind === 'area' && isBackground(record as Area);
  return { target, record, shape, isGround, name: nameOf(record) };
}

export const thingsOn = (layout: MapLayout): Thing[] =>
  kinds.flatMap((kind) =>
    layout[tables[kind]].flatMap(({ id }) => thingOf(layout, { kind, id }) ?? []),
  );

export const footingOf = ({ isGround, target }: Thing): Footing =>
  isGround ? 'ground' : target.kind === 'tree' ? 'tree' : 'solid';

/** A tree has no edge to line up, or to measure to. */
export const linesOf = (thing: Thing): Lines => (thing.target.kind === 'tree' ? 'middle' : 'all');
export const markOf = ({ kind }: MapTarget): Mark => (kind === 'tree' ? 'middle' : 'edge');

/** What an area or a structure is. A bed or a tree is nothing else. */
export const sortOf = ({ target, record }: Thing): Sort | null =>
  'kind' in record ? (`${target.kind}:${record.kind}` as Sort) : null;

/** Whether its corners are its own, each to be moved by itself. Those of an L-shape stay square. */
export const isFreed = ({ target, shape }: Thing, freed: string | null): boolean =>
  shape.type === 'polygon' && (freed === target.id || formOf(shape) === 'own');

export function canBeRound(thing: Thing): boolean {
  const sort = sortOf(thing);
  return !sort || sorts[sort].isRound !== false;
}

/** How tall such a thing mostly is, for whatever nobody has measured. Null when it is flat. */
export function usualHeight({ record }: Thing): number | null {
  if (!('kind' in record)) return null;
  const { kind } = record;
  const usual = kind in structureShade ? structureShade[kind as Structure['kind']] : undefined;
  return (usual ?? areaShade[kind as Area['kind']])?.heightCm || null;
}

/** Beds are compared with beds, and sheds with sheds. */
const isSameSort = (a: Thing, b: Thing): boolean =>
  a.target.kind === b.target.kind && sortOf(a) === sortOf(b);

/** The plot for something new, with what is in its way there: things of the same footing. */
export const groundFor = (layout: MapLayout, footing: Footing): Ground => ({
  plot: { w: layout.plot.widthCm, h: layout.plot.heightCm },
  footing,
  taken: thingsOn(layout)
    .filter((thing) => footingOf(thing) === footing)
    .map(({ shape }) => shape),
});

/** Everything that a thing can be lined up with, the edges of the plot included. */
export function neighboursOf(layout: MapLayout, thing: Thing): Neighbour[] {
  const { widthCm: w, heightCm: h } = layout.plot;
  return [
    { name: '', box: { x: 0, y: 0, w, h }, lines: 'edges', isSolid: false, like: null },
    ...thingsOn(layout)
      .filter((other) => other.target.id !== thing.target.id)
      .map((other): Neighbour => {
        const { w, h } = unrotatedBounds(other.shape);
        return {
          name: other.name,
          box: bounds(other.shape),
          lines: linesOf(other),
          // There is room to walk under a tree, and paths are for walking.
          isSolid: footingOf(other) === 'solid',
          like: isSameSort(other, thing) ? { size: { w, h }, deg: rotationOf(other.shape) } : null,
        };
      }),
  ];
}
