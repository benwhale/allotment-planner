/** What this feature adds to the map: the plants, and the outline of what is being planted. */
import { useMemo, useState } from 'react';
import { type Art, drawSupport } from '@/art';
import { rotationOf, toWorld } from '@/domain/geometry';
import { apart } from '@/domain/rotation';
import type { SupportPiece } from '@/domain/spacing';
import { type Held, type HeldLook, shiftOf } from '@/map';
import type { MapLayer, MapSource, Scene, SceneNode } from '@/map/types';
import { usePlantings } from './data';
import { looksOn } from './model/looks';
import { usePreview } from './preview';

export const plants: MapSource = {
  id: 'plantings',
  order: 10,
  useLooks: (layout, date) => {
    const all = usePlantings();
    const preview = usePreview((s) => s.preview);
    const { beds } = layout;
    const looks = useMemo(() => (all ? looksOn(all, beds, date) : []), [all, beds, date]);
    return useMemo(() => {
      if (!preview) return { plants: looks };
      const { instead, among, below } = preview;
      // What is there now would be gone by the time that the new crop goes in.
      const isInTheWay = (look: (typeof looks)[number]) =>
        instead.has(look.plantingId) ||
        (!among.has(look.plantingId) &&
          preview.looks.some((p) => p.bedId === look.bedId && !apart(p.region, look.region)));
      const kept = looks.filter((look) => !isInTheWay(look));
      const over = kept.findIndex((look) => look.plantingId === below);
      return { plants: kept.toSpliced(over < 0 ? kept.length : over, 0, ...preview.looks) };
    }, [looks, preview]);
  },
};

const TURNS = [0, 90, 180, 270] as const;
type ArtByTurn = Record<(typeof TURNS)[number], Art>;
type Mark = Extract<SceneNode, { type: 'art' }>;
/** What a drawing is made from. Any of it that differs makes another one. */
type Made = readonly [Held['kind'], SupportPiece, turnDeg: number, seed: number, planned: boolean];

/** One drawing for each way that the map can be turned, so that every shadow falls the same way. */
function drawn([kind, piece, turnDeg, seed, isPlanned]: Made): ArtByTurn {
  const of = (turn: number) =>
    drawSupport(kind, piece, { turnDeg: turnDeg + turn, seed, isPlanned });
  return { 0: of(0), 90: of(90), 180: of(180), 270: of(270) };
}

/**
 * Makes the marks of the supports one time after another. The scene is new for every day that is
 * scrubbed past and every step of a drag, so a drawing is kept while it is made from the same, and
 * its mark while it also stands in the same place.
 */
function createSupportMarks(): (scene: Scene) => readonly SceneNode[] {
  let known: ReadonlyMap<string, { made: Made; mark: Mark }> = new Map();
  return ({ plants: looks, layout, stored, crops }) => {
    if (crops !== 'drawn') return [];
    const now = new Map<string, { made: Made; mark: Mark }>();
    const beds = new Map(layout.beds.map((bed) => [bed.id, bed]));
    const before = new Map(stored.beds.map(({ id, shape }) => [id, shape]));
    // The looks are those of every source, and only the ones of this feature say what holds them up.
    for (const look of looks as readonly HeldLook[]) {
      const { plantingId, bedId, planned = false, seed, held } = look;
      const bed = beds.get(bedId);
      if (!bed || !held) continue;
      const { shape } = bed;
      const shift = shiftOf(look, bed, before.get(bedId));
      held.pieces.forEach((piece, i) => {
        const key = `support:${plantingId}:${i}`;
        const turnDeg = piece.deg + rotationOf(shape);
        const made: Made = [held.kind, piece, turnDeg, seed + i, planned];
        const at = toWorld(shape, { x: piece.at.x + shift.x, y: piece.at.y + shift.y });
        const old = known.get(key);
        const isSame = old?.made.every((value, n) => value === made[n]);
        if (old && isSame && old.mark.at.x === at.x && old.mark.at.y === at.y) {
          now.set(key, old);
          return;
        }
        const art = old && isSame ? (old.mark.art as ArtByTurn) : drawn(made);
        const widthCm = art[0].box[2];
        const mark: Mark = { key, band: 'plants', type: 'art', art, at, widthCm, turnDeg };
        now.set(key, { made, mark });
      });
    }
    known = now;
    return [...now.values()].map(({ mark }) => mark);
  };
}

/** What holds the crops up, over the plants that grow on it. */
export const supports: MapLayer = {
  id: 'plant-supports',
  order: 5,
  label: 'Supports',
  kind: 'always',
  useNodes: (scene) => {
    const [marksOf] = useState(createSupportMarks);
    return useMemo(() => marksOf(scene), [marksOf, scene]);
  },
};

/** Not yet real is dashed (docs/02-design.md §5.2). */
export const outlines: MapLayer = {
  id: 'planting-preview',
  order: 10,
  label: 'New planting',
  kind: 'always',
  useNodes: () => {
    const preview = usePreview((s) => s.preview);
    return useMemo(
      () =>
        (preview?.outlines ?? []).flatMap((shape, i) => [
          {
            key: `planting-preview:${i}:casing`,
            band: 'overlay',
            type: 'shape',
            shape,
            stroke: 'var(--map-plate)',
            strokePx: 4,
          },
          {
            key: `planting-preview:${i}`,
            band: 'overlay',
            type: 'shape',
            shape,
            stroke: 'var(--map-key)',
            strokePx: 2,
            dashPx: [8, 6],
          },
        ]),
      [preview],
    );
  },
};
