/**
 * Turns records into a flat, ordered list of things to draw. Pure: the same input always gives the
 * same nodes, and components only draw what is in the list (docs/03-architecture.md §6).
 */
import {
  bedGround,
  type CanopyState,
  canopyStateOn,
  coverTexture,
  drawCanopy,
  drawStructure,
  type Ground,
  hedgeGround,
  placingOf,
  pondGround,
  surfaceGround,
  type TextureKey,
  textureFill,
} from '../art';
import { edgingOf, shiftThen } from '../domain/beds';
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
import { grow, shapePath, softPath } from './outline';
import {
  type Band,
  type BedLook,
  bands,
  type Crops,
  type LabelNode,
  type MapLayout,
  type MapSource,
  type Moisture,
  type PlantLook,
  type Scene,
  type SceneNode,
  type StructureLook,
} from './types';

export interface SceneInput {
  layout: MapLayout;
  /** The layout as it is stored, when `layout` has shapes that are being dragged. */
  stored?: MapLayout;
  plants?: readonly PlantLook[];
  bedLooks?: Readonly<Record<string, BedLook>>;
  structureLooks?: Readonly<Record<string, StructureLook>>;
  date: ISODate;
  crops?: Crops;
  /** False leaves the ground in flat colours. Marks that say something of a bed are still drawn. */
  hasTextures?: boolean;
}

const surfaceFill: Record<Surface, string> = {
  grass: 'var(--map-grass)',
  soil: 'var(--map-soil)',
  woodchip: 'var(--map-woodchip)',
  gravel: 'var(--map-gravel)',
  paving: 'var(--map-paving)',
  fabric: 'var(--map-fabric)',
};

/** One sun for the whole map: a flat shadow, a little to the right and below. */
const SHADOW: Vec = { x: 7, y: 9 };
const byHeight = (times: number): Vec => ({ x: SHADOW.x * times, y: SHADOW.y * times });
const RAISED = byHeight(1.4);
const TALL = byHeight(2);

/** The width of what is round the soil of a bed: its boards, or the crumbly edge of the ground. */
const EDGE_CM = 5;
/** How far inside an empty bed its dashes run. */
const EMPTY_INSET_CM = 16;

// ── One builder per kind of record ───────────────────────────────────────────

export const plotShape = ({ boundary, widthCm: w, heightCm: h }: Plot): Shape =>
  boundary ?? { type: 'rect', x: 0, y: 0, w, h };

/**
 * The marks of a texture are drawn from this many pixels to the centimetre. Below it they are
 * specks, and the flat colour beneath says all there is to say. The starter plot fills a small
 * phone at about 0.27, and at about 0.23 when it is turned level, and its marks must show there:
 * a browser test holds this to that.
 */
export const MARKS_MIN_ZOOM = 0.2;

/** Which marks are drawn: all, only those that say what has been done to a bed, or none. */
type Marks = 'all' | 'telling' | 'none';
const telling: readonly TextureKey[] = [
  'manured',
  'weedy',
  'mulchCompost',
  'mulchStraw',
  'mulchWoodchip',
  'membrane',
];

/** The printed marks that lie over a flat colour: one more fill of the same shape for each. */
function marksOf(
  key: string,
  band: Band,
  shape: Shape,
  marks: readonly TextureKey[],
  which: Marks,
): SceneNode[] {
  if (which === 'none') return [];
  const drawn = which === 'all' ? marks : marks.filter((texture) => telling.includes(texture));
  return drawn.map((texture) => ({
    key: `${key}:marks:${texture}`,
    band,
    type: 'shape',
    shape,
    fill: textureFill(texture),
    minZoom: MARKS_MIN_ZOOM,
  }));
}

function groundNodes(plot: Plot, which: Marks): SceneNode[] {
  const shape = plotShape(plot);
  return [
    {
      key: 'plot',
      band: 'ground',
      type: 'shape',
      shape,
      fill: surfaceFill[plot.ground],
      keyLine: true,
    },
    ...marksOf('plot', 'ground', shape, surfaceGround(plot.ground).marks, which),
  ];
}

function areaNodes(area: Area, which: Marks): SceneNode[] {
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
  // A fence is plain timber.
  const ground: Ground | undefined =
    area.kind === 'hedge'
      ? hedgeGround
      : area.kind === 'pond'
        ? pondGround
        : area.kind === 'fence'
          ? undefined
          : surfaceGround(surface);
  const marks = marksOf(key, band, area.shape, ground?.marks ?? [], which);
  return isTall
    ? [shadowOf(key, area.shape, band, area.kind === 'hedge' ? TALL : SHADOW), body, ...marks]
    : [body, ...marks];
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

/** Darker when wet and paler when dry. Whether to water it is for the bed's plate to say. */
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

/** A bed's soil, inside its boards or its edge. */
export const soilOf = (bed: Bed, shape = bed.shape): Shape => grow(shape, -EDGE_CM);

/**
 * For layers: gives a bed's soil one flat colour, in place of the soil. What is round it, its
 * shadow and its plate stay as they are.
 */
export const paintBed = (bed: Bed, fill: string): SceneNode => ({
  key: `bed:${bed.id}`,
  band: 'beds',
  type: 'shape',
  shape: soilOf(bed),
  fill,
});

/**
 * What is round the soil. Boards and bricks are built: straight, with a key line. Without them the
 * ground just stops, in an uneven lip of pale crumbs with a dark foot. One of the two tones stands
 * out from the soil, wet or dry, and from whatever ground the bed lies in.
 */
function edgeOf(bed: Bed): SceneNode {
  const edging = edgingOf(bed);
  if (edging === 'none') {
    return {
      key: `bed:${bed.id}:edge`,
      band: 'beds',
      type: 'path',
      d: softPath(bed.shape),
      fill: 'var(--map-soil-dry)',
      stroke: 'var(--map-soil-wet)',
      strokePx: 1.5,
    };
  }
  return {
    key: `bed:${bed.id}:boards`,
    band: 'beds',
    type: 'shape',
    shape: bed.shape,
    fill: edging === 'brick' ? 'var(--map-paving)' : 'var(--map-timber)',
    keyLine: true,
  };
}

type Words = Pick<
  LabelNode,
  'text' | 'short' | 'shortest' | 'spoken' | 'moisture' | 'within' | 'cornerPx'
>;

/**
 * For layers: other words on the plate of a bed. Without a `text` it keeps the bed's name. The mark
 * for its water goes in either case, unless the layer sets it.
 */
export const writePlate = (
  { nodes }: Pick<Scene, 'nodes'>,
  { id }: Pick<Bed, 'id'>,
  words: Partial<Words> = {},
): SceneNode[] =>
  nodes.flatMap((node) => {
    if (node.type !== 'label' || node.key !== `bed:${id}:label`) return [];
    const { short, isName, moisture: _, ...plate } = node;
    const name = words.text === undefined && { ...(short && { short }), ...(isName && { isName }) };
    return [{ ...plate, ...name, ...words }];
  });

/** For layers: a bed with nothing to show. It is white and dashed, as what is not there always is. */
export const blankBed = (
  scene: Pick<Scene, 'nodes'>,
  bed: Bed,
  words: Partial<Words> = {},
): SceneNode[] => [
  paintBed(bed, 'var(--map-plate)'),
  dashesIn(bed, 'var(--map-key)'),
  ...writePlate(scene, bed, words),
];

/** Not yet real is dashed, and so is ground that is still free. */
const dashesIn = (bed: Bed, stroke: string): SceneNode => ({
  key: `bed:${bed.id}:empty`,
  band: 'plants',
  type: 'shape',
  shape: grow(bed.shape, -EMPTY_INSET_CM),
  stroke,
  strokePx: 2,
  dashPx: [6, 5],
});

/** What has been done to a bed, as the marks on its soil. Its tone is its water and nothing else. */
const bedMarks = (bed: Bed, look: BedLook): readonly TextureKey[] =>
  bedGround({
    ...(look.moisture && { moisture: look.moisture }),
    ...(look.manured && { manured: true }),
    ...(look.weedy && { weedy: true }),
    mulch: look.mulch ?? bed.mulch,
  }).marks;

function bedNodes(bed: Bed, look: BedLook, isFree: boolean, which: Marks): SceneNode[] {
  const key = `bed:${bed.id}`;
  // A bed at ground level has no height to cast a shadow with, unless something is built round it.
  const isFlat = !bed.raised && edgingOf(bed) === 'none';
  return [
    ...(isFlat ? [] : [shadowOf(key, bed.shape, 'beds', bed.raised ? RAISED : SHADOW)]),
    edgeOf(bed),
    paintBed(bed, soilTones[look.moisture ?? 'fine']),
    ...marksOf(key, 'beds', soilOf(bed), bedMarks(bed, look), which),
    ...(isFree ? [dashesIn(bed, 'var(--map-plate)')] : []),
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: bed.name,
      isName: true,
      ...shortName(bed.name),
      ...(look.needsWater && { moisture: look.needsWater }),
      within: bed.shape,
      edgeCm: EDGE_CM,
    },
  ];
}

/**
 * A cover is a hatch in the plate colour over whatever grows in the bed, so it is drawn after the
 * plants. Fleece, mesh and glass each have a hatch of their own.
 */
function coverNodes(bed: Bed, look: BedLook): SceneNode[] {
  const texture = coverTexture(look.cover ?? bed.cover);
  return texture ? marksOf(`bed:${bed.id}:cover`, 'plants', soilOf(bed), [texture], 'all') : [];
}

/** How thick the wall of a greenhouse, a tunnel or a cage is drawn. */
const WALL_CM = 10;

/** The drawing of a structure, which lies as its footprint does and is lit for the map's turn. */
function structureArt(
  structure: Structure,
  { levelL }: StructureLook,
  key: string,
  band: Band,
): SceneNode {
  const { x, y, rotationDeg, form } = placingOf(structure.shape);
  const { kind, shape } = structure;
  const butt = structure.butt &&
    levelL !== null && { ...structure.butt, ...(levelL !== undefined && { levelL }) };
  const look = { kind, shape, ...(butt && { butt }) };
  const seed = seedOf(structure.id);
  return {
    key,
    band,
    type: 'art',
    art: {
      0: drawStructure(look, 0, seed),
      90: drawStructure(look, 90, seed),
      180: drawStructure(look, 180, seed),
      270: drawStructure(look, 270, seed),
    },
    at: { x, y },
    widthCm: form.w,
    turnDeg: rotationDeg,
  };
}

function structureNodes(
  structure: Structure,
  structureLook: StructureLook,
  hasFrames: boolean,
): SceneNode[] {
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
        // Its glazing bars, hoops or net go over what grows inside, and are left out under a
        // layer, where they would be printed across the colours that tell a bed's state.
        ...(hasFrames ? [structureArt(structure, structureLook, `${key}:frame`, 'trees')] : []),
      ]
    : // A stump lies low and casts no shadow to speak of.
      [
        ...(structure.kind === 'stump' ? [] : [shadowOf(key, shape, 'structures')]),
        structureArt(structure, structureLook, key, 'structures'),
      ];
  return [
    ...body,
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: structure.name,
      isName: true,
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

function treeNodes(tree: Tree, isOutline: boolean, state: CanopyState): SceneNode[] {
  const key = `tree:${tree.id}`;
  const canopy = canopyOf(tree);
  const widthCm = tree.canopyRadiusCm * 2;
  const canopyNodes = (): SceneNode[] => {
    if (isOutline) return cased({ key, band: 'trees', type: 'shape', shape: canopy }, INK);
    // The beds under a tree matter, so it is see-through. A shadow seen through it would only muddy
    // them, so it casts none.
    const at = { x: tree.x, y: tree.y };
    return [
      {
        key,
        band: 'trees',
        type: 'art',
        art: drawCanopy(state, seedOf(tree.id)),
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
      isName: true,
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
 * it was, so that they stay where they stand. On a day before the bed was changed it was elsewhere
 * too. What has the whole bed was set out in the bed of that day.
 */
export function shiftOf({ region }: Pick<PlantLook, 'region'>, bed: Bed, before = bed.shape): Vec {
  const then = shiftThen(bed);
  if (then) return region ? then : { x: 0, y: 0 };
  return cornerShift(before, bed.shape);
}

function plantNodes(look: PlantLook, bed: Bed, before: Shape, isPlain: boolean): SceneNode[] {
  const { shape } = bed;
  const shift = shiftOf(look, bed, before);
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

const noLook: BedLook & StructureLook = {};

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

  return ({
    layout,
    stored = layout,
    plants = [],
    bedLooks = {},
    structureLooks = {},
    date,
    crops = 'drawn',
    hasTextures = true,
  }) => {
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
    // Under a layer the beds are flat colours that tell their state, and marks would read as data.
    const isDrawn = crops === 'drawn';
    const which = !isDrawn ? 'none' : hasTextures ? 'all' : 'telling';
    const lookOf = (bed: Bed) => bedLooks[bed.id] ?? noLook;
    const nodes: SceneNode[] = [
      ...reuse('plot', groundNodes, layout.plot, which),
      ...layout.areas.flatMap((a) => reuse(a.id, areaNodes, a, which)),
      ...layout.beds.flatMap((b) =>
        reuse(b.id, bedNodes, b, lookOf(b), crops !== 'none' && isFree(b), which),
      ),
      ...layout.structures.flatMap((s) =>
        reuse(s.id, structureNodes, s, structureLooks[s.id] ?? noLook, isDrawn),
      ),
      ...(crops === 'none' ? [] : plants).flatMap((look) => {
        const bed = beds.get(look.bedId);
        if (!bed) return [];
        const was = before.get(look.bedId) ?? bed.shape;
        return reuse(look.plantingId, plantNodes, look, bed, was, crops === 'rows');
      }),
      ...(isDrawn ? layout.beds : []).flatMap((b) =>
        reuse(`${b.id}:cover`, coverNodes, b, lookOf(b)),
      ),
      ...layout.trees.flatMap((t) =>
        reuse(
          t.id,
          treeNodes,
          t,
          !isDrawn,
          canopyStateOn(date, { evergreen: t.evergreen, bears: Boolean(t.cropId) }),
        ),
      ),
    ];
    known = now;
    return {
      layout,
      stored,
      plants,
      bedLooks,
      structureLooks,
      date,
      crops,
      nodes: inBandOrder(nodes),
    };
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
  results: readonly ReturnType<MapSource['useLooks']>[],
): Pick<Required<SceneInput>, 'plants' | 'bedLooks' | 'structureLooks'> {
  return {
    plants: results.flatMap((r) => r.plants ?? []),
    bedLooks: mergeById(results.map((r) => r.beds)),
    structureLooks: mergeById(results.map((r) => r.structures)),
  };
}

function mergeById<T extends { spoken?: readonly string[] }>(
  results: readonly (Readonly<Record<string, T>> | undefined)[],
): Record<string, T> {
  const merged: Record<string, T> = {};
  for (const [id, look] of results.flatMap((looks = {}) => Object.entries(looks))) {
    const before = merged[id];
    const spoken = [...(before?.spoken ?? []), ...(look.spoken ?? [])];
    merged[id] = { ...before, ...look, ...(spoken.length > 0 ? { spoken } : {}) };
  }
  return merged;
}

/**
 * What a screen reader says of each bed: its name, what grows there, whether to water it, and the
 * rest. Also of each structure that has more to tell than its name.
 */
export function spokenWords({
  layout,
  plants,
  bedLooks,
  structureLooks,
}: Pick<Scene, 'layout' | 'plants' | 'bedLooks' | 'structureLooks'>): Map<string, string> {
  const full = bedsInUse(layout, plants);
  return new Map([
    ...layout.structures.map(({ id, name }) => {
      const { spoken = [] } = structureLooks[id] ?? noLook;
      return [id, [name, ...spoken].join(', ')] as const;
    }),
    ...layout.beds.map(({ id, name }) => {
      const { needsWater, spoken = [] } = bedLooks[id] ?? noLook;
      const crops = new Set(plants.filter((p) => p.bedId === id).map((p) => p.cropName));
      const words = [
        name,
        ...(full.has(id) ? [] : ['empty']),
        ...crops,
        ...(needsWater ? [waterWords[needsWater].toLowerCase()] : []),
        ...spoken,
      ];
      return [id, words.join(', ')] as const;
    }),
  ]);
}
