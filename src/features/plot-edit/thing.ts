/** Beds, trees, structures and areas as one sort of thing: something with a place and a size. */
import { bounds, rotationOf, unrotatedBounds } from '@/domain/geometry';
import { nameOf } from '@/domain/names';
import type { Area, Bed, Shape, Structure, Tree } from '@/domain/types';
import { isBackground, type MapLayout, type MapTarget, shapeOf } from '@/map';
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

const thingsOn = (layout: MapLayout): Thing[] =>
  kinds.flatMap((kind) =>
    layout[tables[kind]].flatMap(({ id }) => thingOf(layout, { kind, id }) ?? []),
  );

/** A tree has no edge to line up, or to measure to. */
export const linesOf = (thing: Thing): Lines => (thing.target.kind === 'tree' ? 'middle' : 'all');
export const markOf = ({ kind }: MapTarget): Mark => (kind === 'tree' ? 'middle' : 'edge');

/** Beds are compared with beds, and sheds with sheds. */
const sortOf = ({ target, record }: Thing): string =>
  `${target.kind}:${'kind' in record ? record.kind : ''}`;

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
          isSolid: !other.isGround && other.target.kind !== 'tree',
          like:
            sortOf(other) === sortOf(thing)
              ? { size: { w, h }, deg: rotationOf(other.shape) }
              : null,
        };
      }),
  ];
}
