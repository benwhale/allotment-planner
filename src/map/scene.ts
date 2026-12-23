/**
 * Turns records into a flat, ordered list of things to draw. Pure: the same input always gives the
 * same nodes, and components only draw what is in the list (docs/03-architecture.md §6).
 */
import {
  bounds,
  centroid,
  regionToWorld,
  rotatePoint,
  rotationOf,
  toWorld,
  type Vec,
} from '../domain/geometry';
import type { Area, Bed, ISODate, Plot, Shape, Structure, Surface, Tree } from '../domain/types';
import { isDeepEqual } from './equal';
import { canopyOf } from './hit-test';
import {
  type Band,
  type BedLook,
  bands,
  type MapLayout,
  type PlantLook,
  type Scene,
  type SceneNode,
} from './types';

export interface SceneInput {
  layout: MapLayout;
  plants?: readonly PlantLook[];
  bedLooks?: Readonly<Record<string, BedLook>>;
  date: ISODate;
}

const surfaceFill: Record<Surface, string> = {
  grass: 'var(--map-grass)',
  soil: 'var(--map-soil)',
  woodchip: 'var(--map-woodchip)',
  gravel: 'var(--map-gravel)',
  paving: 'var(--map-paving)',
};

const SHADOW: Vec = { x: 7, y: 9 };

// ── One builder per kind of record ───────────────────────────────────────────

function groundNodes(plot: Plot): SceneNode[] {
  const shape: Shape = plot.boundary ?? {
    type: 'rect',
    x: 0,
    y: 0,
    w: plot.widthCm,
    h: plot.heightCm,
  };
  return [
    {
      key: 'plot',
      band: 'ground',
      type: 'shape',
      shape,
      fill: surfaceFill[plot.ground],
      stroke: 'var(--map-grass-shade)',
      strokeCm: 4,
      cornerCm: 10,
    },
  ];
}

function areaNodes(area: Area): SceneNode[] {
  const key = `area:${area.id}`;
  // Hedges and fences stand over the beds beside them, but a stump or gate in one still shows.
  const isTall = area.kind === 'hedge' || area.kind === 'fence';
  const band = isTall ? 'structures' : 'areas';
  const fill =
    area.kind === 'hedge'
      ? 'var(--map-hedge)'
      : area.kind === 'fence'
        ? 'var(--map-timber)'
        : area.kind === 'pond'
          ? 'var(--water)'
          : surfaceFill[area.surface ?? (area.kind === 'path' ? 'woodchip' : 'grass')];
  const body: SceneNode = {
    key,
    band,
    type: 'shape',
    shape: area.shape,
    fill,
    cornerCm: area.kind === 'hedge' ? 14 : 6,
  };
  return isTall ? [shadowOf(key, area.shape, band, 14), body] : [body];
}

function shadowOf(key: string, shape: Shape, band: Band, cornerCm: number): SceneNode {
  return {
    key: `${key}:shadow`,
    band,
    type: 'shape',
    shape,
    fill: 'var(--map-shadow)',
    offset: SHADOW,
    cornerCm,
  };
}

const soilTone = (look: BedLook): string => {
  if (look.moisture === 'wet') return 'var(--map-soil-wet)';
  if (look.moisture === 'today') return 'var(--map-soil-dry)';
  return look.manured ? 'var(--map-soil-manured)' : 'var(--map-soil)';
};

/** "Bed 12" is still known by its number when the whole name does not fit. */
function shortName(name: string): { short?: string } {
  const [short] = name.match(/\b\d+[a-z]?$/i) ?? [];
  return short && short !== name ? { short } : {};
}

function bedNodes(bed: Bed, look: BedLook, cropNames: readonly string[]): SceneNode[] {
  const key = `bed:${bed.id}`;
  return [
    shadowOf(key, bed.shape, 'beds', 10),
    {
      key,
      band: 'beds',
      type: 'shape',
      shape: bed.shape,
      fill: soilTone(look),
      stroke: 'var(--map-timber)',
      strokeCm: bed.raised ? 8 : 4,
      cornerCm: 10,
    },
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: bed.name,
      ...shortName(bed.name),
      ...(cropNames.length > 0 ? { detail: cropNames.join(', ') } : {}),
      within: bed.shape,
    },
  ];
}

/** There may be beds inside these. */
const walkIn: readonly Structure['kind'][] = ['greenhouse', 'polytunnel', 'coldframe', 'fruitcage'];

function structureNodes(structure: Structure): SceneNode[] {
  const key = `structure:${structure.id}`;
  const isWalkIn = walkIn.includes(structure.kind);
  const body: SceneNode = {
    key,
    band: 'structures',
    type: 'shape',
    shape: structure.shape,
    fill: structure.kind === 'waterbutt' ? 'var(--water)' : 'var(--map-timber)',
    stroke: 'var(--map-shadow)',
    strokeCm: 4,
    cornerCm: 4,
  };
  return [
    ...(isWalkIn
      ? [
          {
            ...body,
            key: `${key}:cover`,
            fill: 'var(--surface)',
            stroke: undefined,
            opacity: 0.25,
          },
          { ...body, fill: 'none', stroke: 'var(--map-timber)', strokeCm: 8 },
        ]
      : [shadowOf(key, structure.shape, 'structures', 4), body]),
    {
      key: `${key}:label`,
      band: 'labels',
      type: 'label',
      text: structure.name,
      within: structure.shape,
    },
  ];
}

function treeNodes(tree: Tree): SceneNode[] {
  const key = `tree:${tree.id}`;
  const canopy = canopyOf(tree);
  return [
    shadowOf(key, canopy, 'trees', 0),
    {
      key,
      band: 'trees',
      type: 'shape',
      shape: canopy,
      fill: 'var(--map-canopy)',
      opacity: 0.7,
    },
    {
      key: `${key}:trunk`,
      band: 'trees',
      type: 'shape',
      shape: { type: 'circle', cx: tree.x, cy: tree.y, r: 12 },
      fill: 'var(--map-timber)',
    },
    { key: `${key}:label`, band: 'labels', type: 'label', text: tree.name, within: canopy },
  ];
}

/** A repeatable number from 0 to 1 for the nth plant of a planting. */
export function jitter(seed: number, n: number): number {
  let h = Math.imul(seed ^ (n + 0x9e3779b9), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 0x1_0000_0000;
}

function plantNodes(look: PlantLook, bed: Shape): SceneNode[] {
  const turn = rotationOf(bed);
  return [
    {
      key: `plants:${look.plantingId}`,
      band: 'plants',
      type: 'plants',
      look,
      ground: look.region ? regionToWorld(bed, look.region) : bed,
      items: look.positions.map((p, n) => ({
        ...toWorld(bed, p),
        sizeCm: look.plantCm * (0.88 + jitter(look.seed, n * 2) * 0.24),
        turnDeg: Math.round(turn + jitter(look.seed, n * 2 + 1) * 360) % 360,
      })),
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

  return ({ layout, plants = [], bedLooks = {}, date }) => {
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
    const crops = new Map<string, Set<string>>();
    for (const { bedId, cropName } of plants) {
      crops.set(bedId, (crops.get(bedId) ?? new Set()).add(cropName));
    }
    const nodes: SceneNode[] = [
      ...reuse('plot', groundNodes, layout.plot),
      ...layout.areas.flatMap((a) => reuse(a.id, areaNodes, a)),
      ...layout.beds.flatMap((b) =>
        reuse(b.id, bedNodes, b, bedLooks[b.id] ?? noLook, [...(crops.get(b.id) ?? [])]),
      ),
      ...layout.structures.flatMap((s) => reuse(s.id, structureNodes, s)),
      ...plants.flatMap((look) => {
        const bed = beds.get(look.bedId);
        return bed ? reuse(look.plantingId, plantNodes, look, bed.shape) : [];
      }),
      ...layout.trees.flatMap((t) => reuse(t.id, treeNodes, t)),
    ];
    known = now;
    return { layout, plants, bedLooks, date, nodes: inBandOrder(nodes) };
  };
}

/** Bottom band first; within a band, the order they were given. */
export function inBandOrder(nodes: readonly SceneNode[]): SceneNode[] {
  return bands.flatMap((band) => nodes.filter((n) => n.band === band));
}

/** Adds a layer's nodes. One with the key of a base node takes its place. */
export function withExtraNodes(
  base: readonly SceneNode[],
  extra: readonly SceneNode[],
): readonly SceneNode[] {
  if (extra.length === 0) return base;
  const replaced = new Set(extra.map((n) => n.key));
  return inBandOrder([...base.filter((n) => !replaced.has(n.key)), ...extra]);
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

// ── SVG path data ────────────────────────────────────────────────────────────

const n = (value: number) => Math.round(value * 100) / 100;

/** A shape as path data, with rounded corners where asked. */
export function shapePath(shape: Shape, cornerCm = 0): string {
  if (shape.type === 'circle') {
    const { cx, cy, r } = shape;
    return `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0z`;
  }
  const box = bounds({ ...shape, rotationDeg: 0 });
  const centre = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const corners: Vec[] =
    shape.type === 'rect'
      ? [
          { x: shape.x, y: shape.y },
          { x: shape.x + shape.w, y: shape.y },
          { x: shape.x + shape.w, y: shape.y + shape.h },
          { x: shape.x, y: shape.y + shape.h },
        ]
      : shape.points.map(([x, y]) => ({ x, y }));
  const ring = corners.map((p) => rotatePoint(p, centre, rotationOf(shape)));
  if (cornerCm <= 0) return `M${ring.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z`;
  return ring
    .map((p, i) => {
      const before = ring[(i + ring.length - 1) % ring.length] as Vec;
      const after = ring[(i + 1) % ring.length] as Vec;
      const towards = (q: Vec) => {
        const gap = Math.hypot(q.x - p.x, q.y - p.y);
        const r = Math.min(cornerCm, gap / 2);
        const t = gap === 0 ? 0 : r / gap;
        return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
      };
      const a = towards(before);
      const b = towards(after);
      return `${i === 0 ? 'M' : 'L'}${n(a.x)} ${n(a.y)}Q${n(p.x)} ${n(p.y)} ${n(b.x)} ${n(b.y)}`;
    })
    .join('')
    .concat('Z');
}
