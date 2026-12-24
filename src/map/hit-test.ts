/** What is under a finger. Pure: works on records, not on what is drawn. */
import { bounds, distanceToShape, type Vec } from '../domain/geometry';
import type { Area, Shape, Structure, Tree } from '../domain/types';
import type { MapLayout, MapState, MapTarget, MapTargetKind } from './types';

/** Paths and grass are background in View mode: tapping them clears the selection. */
export const isBackground = ({ kind }: Pick<Area, 'kind'>): boolean =>
  kind === 'path' || kind === 'grass' || kind === 'other';

const walkIn: readonly Structure['kind'][] = ['greenhouse', 'polytunnel', 'coldframe', 'fruitcage'];

/** Beds may stand inside these, so they are see-through and lie under the beds for a finger. */
export const isWalkIn = (structure: Structure): boolean => walkIn.includes(structure.kind);

/** What a tap may select in a mode. */
export function selectable(layout: MapLayout, mode: MapState['mode']): MapLayout {
  if (mode === 'edit') return layout;
  return { ...layout, areas: layout.areas.filter((a) => !isBackground(a)) };
}

/** Fingers are this forgiving around small things. */
const REACH_PX = 24;
/** A small thing on top of a bed is this easy to hit without stealing taps from the bed. */
const SMALL_PX = 14;

export const canopyOf = (t: Tree): Shape => ({
  type: 'circle',
  cx: t.x,
  cy: t.y,
  r: t.canopyRadiusCm,
});

/** The footprint of whatever a target points at, or null when it is gone. */
export function shapeOf(layout: MapLayout, target: MapTarget): Shape | null {
  switch (target.kind) {
    case 'bed':
      return layout.beds.find((b) => b.id === target.id)?.shape ?? null;
    case 'structure':
      return layout.structures.find((s) => s.id === target.id)?.shape ?? null;
    case 'area':
      return layout.areas.find((a) => a.id === target.id)?.shape ?? null;
    case 'tree': {
      const tree = layout.trees.find((t) => t.id === target.id);
      return tree ? canopyOf(tree) : null;
    }
  }
}

/** The same for whatever has an id, as drafts are kept. */
export function shapeById(layout: MapLayout, id: string): Shape | null {
  for (const kind of ['bed', 'tree', 'structure', 'area'] as const) {
    const shape = shapeOf(layout, { kind, id });
    if (shape) return shape;
  }
  return null;
}

/**
 * Everything at a point, topmost first: trees, structures, beds, what the beds stand inside, and
 * hedges or other areas.
 * When nothing is right there, the nearest thing within a finger's reach, so that thin beds and
 * small structures can still be tapped on a zoomed-out map.
 */
export function hitTest(
  layout: MapLayout,
  at: Vec,
  zoom: number,
  kinds: readonly MapTargetKind[] = ['bed', 'tree', 'structure', 'area'],
): MapTarget[] {
  const candidates: { target: MapTarget; shape: Shape }[] = [];
  const add = (kind: MapTargetKind, rows: readonly { id: string; shape: Shape }[]) => {
    if (!kinds.includes(kind)) return;
    for (const row of [...rows].reverse()) {
      candidates.push({ target: { kind, id: row.id }, shape: row.shape });
    }
  };
  add(
    'tree',
    layout.trees.map((t) => ({ id: t.id, shape: canopyOf(t) })),
  );
  add(
    'structure',
    layout.structures.filter((s) => !isWalkIn(s)),
  );
  add('bed', layout.beds);
  add('structure', layout.structures.filter(isWalkIn));
  add('area', layout.areas);

  const near = candidates.map((c) => ({ ...c, gapPx: distanceToShape(c.shape, at) * zoom }));
  const isSmall = (shape: Shape) => {
    const b = bounds(shape);
    return Math.max(b.w, b.h) * zoom < SMALL_PX * 2;
  };
  const direct = near.filter((c) => c.gapPx <= (isSmall(c.shape) ? SMALL_PX / 2 : 0));
  if (direct.length > 0) return direct.map((c) => c.target);

  const nearest = near.filter((c) => c.gapPx <= REACH_PX).sort((a, b) => a.gapPx - b.gapPx)[0];
  return nearest ? [nearest.target] : [];
}

const isSame = (a: MapTarget | null, b: MapTarget | null | undefined) =>
  a?.kind === b?.kind && a?.id === b?.id;

/**
 * What a tap selects. Tapping again where the selected thing is goes to the one beneath it, so a
 * bed under a tree can be reached; with nothing beneath, it stays selected.
 */
export function nextSelection(
  hits: readonly MapTarget[],
  selected: MapTarget | null,
): MapTarget | null {
  const at = hits.findIndex((h) => isSame(selected, h));
  return hits[(at + 1) % Math.max(1, hits.length)] ?? null;
}
