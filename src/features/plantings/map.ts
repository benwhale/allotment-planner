/** What this feature adds to the map: the plants, and the outline of what is being planted. */
import { useMemo } from 'react';
import { apart } from '@/domain/rotation';
import type { MapLayer, MapSource } from '@/map/types';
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
