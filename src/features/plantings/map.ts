/** What this feature adds to the map: the plants, and the outline of what is being planted. */
import { useMemo } from 'react';
import { type Art, drawSupport, type SupportKind } from '@/art';
import { rotationOf, toWorld } from '@/domain/geometry';
import { apart } from '@/domain/rotation';
import type { Bed } from '@/domain/types';
import type { MapLayer, MapSource, SceneNode } from '@/map/types';
import { usePlantings } from './data';
import { type HeldLook, looksOn } from './model/looks';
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

/** One drawing for each way that the map can be turned, so that every shadow falls the same way. */
function supportNodes(
  { plantingId, planned = false, seed, held }: HeldLook,
  bed: Pick<Bed, 'shape'>,
): SceneNode[] {
  const bedDeg = rotationOf(bed.shape);
  return (held?.pieces ?? []).map((piece, i): SceneNode => {
    const turnDeg = piece.deg + bedDeg;
    const drawn = TURNS.map((turn) => [
      turn,
      drawSupport(held?.kind as SupportKind, piece, {
        turnDeg: turnDeg + turn,
        seed: seed + i,
        isPlanned: planned,
      }),
    ]);
    const art = Object.fromEntries(drawn) as Record<(typeof TURNS)[number], Art>;
    return {
      key: `support:${plantingId}:${i}`,
      band: 'plants',
      type: 'art',
      art,
      at: toWorld(bed.shape, piece.at),
      widthCm: art[0].box[2],
      turnDeg,
    };
  });
}

/** What holds the crops up, over the plants that grow on it. */
export const supports: MapLayer = {
  id: 'plant-supports',
  order: 5,
  label: 'Supports',
  kind: 'always',
  useNodes: ({ plants, layout, crops }) =>
    useMemo(() => {
      if (crops !== 'drawn') return [];
      const beds = new Map(layout.beds.map((bed) => [bed.id, bed]));
      // `plants` has the looks of every source, and only those of this one say what holds them up.
      return plants.flatMap((look: HeldLook) => {
        const bed = beds.get(look.bedId);
        return bed && look.held ? supportNodes(look, bed) : [];
      });
    }, [plants, layout.beds, crops]),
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
