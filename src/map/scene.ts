/**
 * Turns records into a flat, ordered list of things to draw. Pure: the same input always gives the
 * same nodes, and components only draw what is in the list (docs/03-architecture.md §6).
 */
import { drawGlyph, splitArt } from '../art';
import {
  centroid,
  contains,
  cornerShift,
  localBedShape,
  rotationOf,
  toWorld,
  translate,
  type Vec,
} from '../domain/geometry';
import type { Area, Bed, ISODate, Plot, Shape, Structure, Surface, Tree } from '../domain/types';
import { waterWords } from '../ui/Water';
import { isDeepEqual } from './equal';
import { canopyOf, isWalkIn } from './hit-test';
import { grow, shapePath } from './outline';
import {
  type Band,
  type BedLook,
  bands,
  type Crops,
  type MapLayout,
  type Moisture,
  type PlantLook,
  type Scene,
  type SceneNode,
} from './types';

export interface SceneInput {
  layout: MapLayout;
  /** The layout as it is stored, when `layout` has shapes that are being dragged. */
  stored?: MapLayout;
  plants?: readonly PlantLook[];
  bedLooks?: Readonly<Record<string, BedLook>>;
  date: ISODate;
  crops?: Crops;
}

const surfaceFill: Record<Surface, string> = {
  grass: 'var(--map-grass)',
  soil: 'var(--map-soil)',
  woodchip: 'var(--map-woodchip)',
  gravel: 'var(--map-gravel)',
  paving: 'var(--map-paving)',
};

/** One sun for the whole map: a flat shadow, a little to the right and below. */
const SHADOW: Vec = { x: 7, y: 9 };
const byHeight = (times: number): Vec => ({ x: SHADOW.x * times, y: SHADOW.y * times });
const RAISED = byHeight(1.4);
const TALL = byHeight(2);

/** The width of the boards round a bed. */
const BOARD_CM = 5;
/** How far inside an empty bed its dashes run. */
const EMPTY_INSET_CM = 16;

// ── One builder per kind of record ───────────────────────────────────────────

export const plotShape = ({ boundary, widthCm: w, heightCm: h }: Plot): Shape =>
  boundary ?? { type: 'rect', x: 0, y: 0, w, h };

function groundNodes(plot: Plot): SceneNode[] {
  return [
    {
      key: 'plot',
      band: 'ground',
      type: 'shape',
      shape: plotShape(plot),
      fill: surfaceFill[plot.ground],
      keyLine: true,
    },
  ];
}

function areaNodes(area: Area): SceneNode[] {
  const key = `area:${area.id}`;
  // Hedges and fences stand over the beds beside them, but a stump or gate in one still shows.
  const isTall = area.kind === 'hedge' || area.kind === 'fence';
  const band = isTall ? 'structures' : 'areas';
  const surface = area.surface ?? (area.kind === 'path' ? 'woodchip' : 'grass');
  const fill =
    area.kind === 'hedge'
      ? 'var(--map-hedge)'
      : area.kind === 'fence'
        ? 'var(--map-timber)'
        : area.kind === 'pond'
          ? 'var(--art-water)'
          : surfaceFill[surface];
  // What was built has a key line, and what grows or was strewn has none.
  const isBuilt =
    area.kind === 'fence' ||
    area.kind === 'pond' ||
    (area.kind !== 'hedge' && surface === 'paving');
  const body: SceneNode = {
    key,
    band,
    type: 'shape',
    shape: area.shape,
    fill,
    ...(isBuilt && { keyLine: true }),
  };
  return isTall
    ? [shadowOf(key, area.shape, band, area.kind === 'hedge' ? TALL : SHADOW), body]
    : [body];
}

function shadowOf(key: string, shape: Shape, band: Band, offset = SHADOW): SceneNode {
  return {
    key: `${key}:shadow`,
    band,
    type: 'shape',
    shape,
    fill: 'var(--map-shadow)',
    offset,
  };
}

/** Darker when wet and paler when dry. The square on the bed's plate says the same for certain. */
const soilTones: Record<Moisture, string> = {
  wet: 'var(--map-soil-wet)',
  fine: 'var(--map-soil)',
  soon: 'color-mix(in srgb, var(--map-soil) 45%, var(--map-soil-dry))',
  today: 'var(--map-soil-dry)',
};

/** When the whole name does not fit, "Bed 12" is still known as 12 and "Rhubarb bed" as Rhubarb. */
function shortName(name: string): { short?: string } {
  const short = name.match(/\b\d+[a-z]?$/i)?.[0] ?? name.match(/^(.+) bed$/i)?.[1];
  return short && short !== name ? { short } : {};
}

/** Boards edge every bed unless its record says that it has none. */
const boardsOf = (bed: Bed): number => (bed.edging === 'none' ? 0 : BOARD_CM);

/** A bed's soil, inside its boards. */
const soilOf = (bed: Bed, shape = bed.shape): Shape => {
  const boards = boardsOf(bed);
  return boards > 0 ? grow(shape, -boards) : shape;
};

/**
 * For layers: gives a bed's soil one flat colour, in place of the soil. Its boards, its shadow and
 * its plate stay as they are.
 */
export const paintBed = (bed: Bed, fill: string): SceneNode => ({
  key: `bed:${bed.id}`,
  band: 'beds',
  type: 'shape',
  shape: soilOf(bed),
  fill,
  // Without boards, the edge of the soil is the edge of the bed.
  ...(boardsOf(bed) === 0 && { keyLine: true }),
});

function bedNodes(bed: Bed, look: BedLook, isFree: boolean): SceneNode[] {
  const key = `bed:${bed.id}`;
  const boards = boardsOf(bed);
  const soil = paintBed(bed, soilTones[look.moisture ?? 'fine']);
  return [
    ...(boards > 0
      ? [
          shadowOf(key, bed.shape, 'beds', bed.raised ? RAISED : SHADOW),
          {
            key: `${key}:boards`,
            band: 'beds',
            type: 'shape',
            shape: bed.shape,
            fill: bed.edging === 'brick' ? 'var(--map-paving)' : 'var(--map-timber)',
            keyLine: true,
          } satisfies SceneNode,
          soil,
        ]
      : [soil]),
    // Not yet real is dashed, and so is the space that is still free.
    ...(isFree
      ? [
          {
            key: `${key}:empty`,
            band: 'plants',
            type: 'shape',
            shape: grow(bed.shape, -EMPTY_INSET_CM),
            stroke: 'var(--map-plate)',
            strokePx: 2,
            dashPx: [6, 5],
          } satisfies SceneNode,
        ]
      : []),
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: bed.name,
      ...shortName(bed.name),
      ...(look.moisture && { moisture: look.moisture }),
      within: bed.shape,
      edgeCm: boards,
    },
  ];
}

/** How thick the wall of a greenhouse, a tunnel or a cage is drawn. */
const WALL_CM = 10;

function structureNodes(structure: Structure): SceneNode[] {
  const key = `structure:${structure.id}`;
  const { shape } = structure;
  const look = { key, band: 'structures', keyLine: true } as const;
  const body: SceneNode[] = isWalkIn(structure)
    ? [
        // Its wall alone, as a plan has it. The beds inside keep the colours that tell their state.
        {
          ...look,
          type: 'path',
          d: shapePath(shape) + shapePath(grow(shape, -WALL_CM)),
          fill: 'var(--map-plate)',
          className: 'map-wall',
        },
      ]
    : [
        shadowOf(key, shape, 'structures'),
        {
          ...look,
          type: 'shape',
          shape,
          fill: structure.kind === 'waterbutt' ? 'var(--art-water)' : 'var(--map-timber)',
        },
      ];
  return [
    ...body,
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: structure.name,
      within: shape,
      edgeCm: isWalkIn(structure) ? WALL_CM : 0,
    },
  ];
}

/** Across on screen at every zoom. A stroke with round ends that goes nowhere is a dot. */
const TRUNK_PX = 9;
/** The lobes of a grown tree reach this far across the box that it is drawn in. */
const CANOPY_SHARE = 0.94;

/** A number that is always the same for the same record, for drawings that differ by a seed. */
const seedOf = (id: string): number =>
  [...id].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;

function treeNodes(tree: Tree, isOutline: boolean): SceneNode[] {
  const key = `tree:${tree.id}`;
  const canopy = canopyOf(tree);
  const widthCm = tree.canopyRadiusCm * 2;
  const canopyNodes = (): SceneNode[] => {
    if (isOutline) return cased({ key, band: 'trees', type: 'shape', shape: canopy }, INK);
    // The beds under a tree matter, so it is see-through. A shadow seen through it would only muddy
    // them, so it casts none.
    const { standing } = splitArt(drawGlyph('tree', 3, widthCm, seedOf(tree.id)));
    const at = { x: tree.x, y: tree.y };
    return [
      {
        key,
        band: 'trees',
        type: 'art',
        art: standing,
        at,
        widthCm: widthCm / CANOPY_SHARE,
        opacity: 0.7,
      },
    ];
  };
  return [
    ...canopyNodes(),
    // The trunk stays solid, so that the tree can be found under its own leaves.
    ...cased(
      { key: `${key}:trunk`, band: 'trees', type: 'path', d: `M${tree.x} ${tree.y}h0.01` },
      INK,
      { px: TRUNK_PX, edgePx: 1.5 },
    ),
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: tree.name,
      within: canopy,
      isHung: true,
    },
  ];
}

const INK = 'var(--map-key)';

/**
 * A line in an ink, edged in the colour of the plates so that it reads on soil, on grass and on
 * every colour that a layer gives a bed. Its width stays the same on screen.
 */
export function cased(
  node: Extract<SceneNode, { type: 'shape' | 'path' }>,
  ink: string,
  { px = 2, edgePx = 1.2, dashPx }: { px?: number; edgePx?: number; dashPx?: number[] } = {},
): SceneNode[] {
  const line = (key: string, stroke: string, strokePx: number): SceneNode => ({
    ...node,
    key,
    stroke,
    strokePx,
    ...(dashPx && { dashPx }),
  });
  return [line(`${node.key}:casing`, 'var(--map-plate)', px + edgePx * 2), line(node.key, ink, px)];
}

/** A repeatable number from 0 to 1 for the nth plant of a planting. */
export function jitter(seed: number, n: number): number {
  let h = Math.imul(seed ^ (n + 0x9e3779b9), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

/**
 * Crops are measured from a corner of their bed. When that corner is dragged, `before` tells where
 * it was, so that they stay where they stand.
 */
function plantNodes(look: PlantLook, bed: Bed, before: Shape, isPlain: boolean): SceneNode[] {
  const { shape } = bed;
  const shift = cornerShift(before, shape);
  return [
    {
      key: `plants:${look.plantingId}`,
      band: 'plants',
      type: 'plants',
      look,
      at: toWorld(shape, shift),
      turnDeg: rotationOf(shape),
      soil: translate(soilOf(bed, localBedShape(shape)), -shift.x, -shift.y),
      ...(isPlain && { isPlain }),
    },
  ];
}

// ── The whole scene ──────────────────────────────────────────────────────────

const noLook: BedLook = {};

/** Builds one scene. A map that keeps changing uses `createSceneBuilder`. */
export const buildScene = (input: SceneInput): Scene => createSceneBuilder()(input);

/**
 * Builds scenes one after another. Whatever a record's nodes are made from is compared with last
 * time, and the same node objects are given back when nothing changed, so that React draws again
 * only what did. The comparison is by value because rows read from the database are new objects
 * every time.
 */
export function createSceneBuilder(): (input: SceneInput) => Scene {
  let known: ReadonlyMap<string, { from: readonly unknown[]; nodes: SceneNode[] }> = new Map();

  return ({ layout, stored = layout, plants = [], bedLooks = {}, date, crops = 'drawn' }) => {
    const now = new Map<string, { from: readonly unknown[]; nodes: SceneNode[] }>();
    const reuse = <T extends readonly unknown[]>(
      key: string,
      build: (...from: T) => SceneNode[],
      ...from: T
    ): SceneNode[] => {
      const old = known.get(key);
      const nodes = old && isDeepEqual(old.from, from) ? old.nodes : build(...from);
      now.set(key, { from, nodes });
      return nodes;
    };

    const beds = new Map(layout.beds.map((b) => [b.id, b]));
    const before = new Map(stored.beds.map((b) => [b.id, b.shape]));
    const full = bedsInUse(layout, plants);
    // Where the whole bed has been given to a crop, its own dashes say that it is not there yet.
    const promised = plants
      .filter((p) => p.planned && !p.region && p.positions.length > 0)
      .map((p) => p.bedId);
    const isFree = (bed: Bed) => !full.has(bed.id) && !promised.includes(bed.id);
    const nodes: SceneNode[] = [
      ...reuse('plot', groundNodes, layout.plot),
      ...layout.areas.flatMap((a) => reuse(a.id, areaNodes, a)),
      ...layout.beds.flatMap((b) =>
        reuse(b.id, bedNodes, b, bedLooks[b.id] ?? noLook, crops !== 'none' && isFree(b)),
      ),
      ...layout.structures.flatMap((s) => reuse(s.id, structureNodes, s)),
      ...(crops === 'none' ? [] : plants).flatMap((look) => {
        const bed = beds.get(look.bedId);
        if (!bed) return [];
        const was = before.get(look.bedId) ?? bed.shape;
        return reuse(look.plantingId, plantNodes, look, bed, was, crops === 'rows');
      }),
      ...layout.trees.flatMap((t) => reuse(t.id, treeNodes, t, crops !== 'drawn')),
    ];
    known = now;
    return { layout, plants, bedLooks, date, nodes: inBandOrder(nodes) };
  };
}

/** The beds in which something stands, which may be a tree. What is only planned does not count. */
function bedsInUse(layout: MapLayout, plants: readonly PlantLook[]): Set<string> {
  return new Set([
    ...plants.filter((p) => !p.planned).map((p) => p.bedId),
    ...layout.beds.filter((b) => layout.trees.some((t) => contains(b.shape, t))).map((b) => b.id),
  ]);
}

/**
 * Bottom band first; within a band, shadows and then the order they were given. Things of one band
 * are about as high as each other, so none of them stands in another's shadow.
 */
export function inBandOrder(nodes: readonly SceneNode[]): SceneNode[] {
  return bands.flatMap((band) => {
    const own = nodes.filter((n) => n.band === band);
    return [...own.filter(isShadow), ...own.filter((n) => !isShadow(n))];
  });
}

export const isShadow = (node: SceneNode): boolean =>
  node.type === 'shape' && node.offset !== undefined;

/** Adds a layer's nodes. One with the key of a base node takes its place. */
export function withExtraNodes(
  base: readonly SceneNode[],
  extra: readonly SceneNode[],
): readonly SceneNode[] {
  if (extra.length === 0) return base;
  const byKey = new Map(extra.map((n) => [n.key, n]));
  const isSwap = new Set<SceneNode>();
  const kept = base.flatMap((node) => {
    const other = byKey.get(node.key);
    if (!other) return [node];
    if (other.band !== node.band) return [];
    isSwap.add(other);
    return [other];
  });
  return inBandOrder([...kept, ...extra.filter((n) => !isSwap.has(n))]);
}

/** The layout with shapes that are being dragged put in place. */
export function withDrafts(layout: MapLayout, drafts: Readonly<Record<string, Shape>>): MapLayout {
  if (Object.keys(drafts).length === 0) return layout;
  const move = <T extends { id: string; shape: Shape }>(row: T): T => {
    const shape = drafts[row.id];
    return shape ? { ...row, shape } : row;
  };
  return {
    plot: layout.plot,
    areas: layout.areas.map(move),
    beds: layout.beds.map(move),
    structures: layout.structures.map(move),
    trees: layout.trees.map((tree) => {
      const shape = drafts[tree.id];
      if (!shape) return tree;
      const c = centroid(shape);
      const canopyRadiusCm = shape.type === 'circle' ? shape.r : tree.canopyRadiusCm;
      return { ...tree, x: c.x, y: c.y, canopyRadiusCm };
    }),
  };
}

/** Joins what the sources say, in order (see MapSource). */
export function mergeLooks(
  results: readonly {
    plants?: readonly PlantLook[];
    beds?: Readonly<Record<string, BedLook>>;
  }[],
): { plants: PlantLook[]; bedLooks: Record<string, BedLook> } {
  const bedLooks: Record<string, BedLook> = {};
  for (const { beds = {} } of results) {
    for (const [id, look] of Object.entries(beds)) {
      const before = bedLooks[id];
      const spoken = [...(before?.spoken ?? []), ...(look.spoken ?? [])];
      bedLooks[id] = { ...before, ...look, ...(spoken.length > 0 ? { spoken } : {}) };
    }
  }
  return { plants: results.flatMap((r) => r.plants ?? []), bedLooks };
}

/** What a screen reader says of each bed: its name, what grows there, its water, and the rest. */
export function bedWords({
  layout,
  plants,
  bedLooks,
}: Pick<Scene, 'layout' | 'plants' | 'bedLooks'>): Map<string, string> {
  const full = bedsInUse(layout, plants);
  return new Map(
    layout.beds.map(({ id, name }) => {
      const { moisture, spoken = [] } = bedLooks[id] ?? noLook;
      const crops = new Set(plants.filter((p) => p.bedId === id).map((p) => p.cropName));
      const words = [
        name,
        ...(full.has(id) ? [] : ['empty']),
        ...crops,
        ...(moisture ? [waterWords[moisture].toLowerCase()] : []),
        ...spoken,
      ];
      return [id, words.join(', ')];
    }),
  );
}
