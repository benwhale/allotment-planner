import { memo, useMemo } from 'react';
import { useToday } from '@/app/shell';
import { bounds, pivot, translate } from '@/domain/geometry';
import type { Plot, Surface } from '@/domain/types';
import { type MapLayout, MapPicture, useMapStore } from '@/map';
import type { Kind } from '../model/kinds';

/** Ground on every side, as a share of the thing. */
const MARGIN = 0.12;
const SIZE_PX = 56;

const unsaved = { id: 'picture', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 };

/** The ground that the real plot has, unless the thing would not show on it. */
function groundFor({ kind, fields }: Pick<Kind, 'kind' | 'fields'>, { ground }: Plot): Surface {
  const own = kind === 'area' && 'surface' in fields ? fields.surface : undefined;
  const surface = kind === 'area' && 'kind' in fields && fields.kind === 'grass' ? 'grass' : own;
  if (surface !== ground) return ground;
  return ground === 'soil' ? 'grass' : 'soil';
}

/** One thing on a plot of its own. */
function pictured({ kind, shape, fields }: Kind, plot: Plot): MapLayout {
  const { w, h } = bounds(shape);
  const side = Math.round(Math.max(w, h) * (1 + MARGIN * 2));
  const { x, y } = pivot(shape);
  const own = translate(shape, Math.round(side / 2 - x), Math.round(side / 2 - y));
  const row = { ...unsaved, plotId: plot.id, name: '', shape: own, z: 0 };
  const layout: MapLayout = {
    plot: {
      ...plot,
      widthCm: side,
      heightCm: side,
      boundary: undefined,
      ground: groundFor({ kind, fields }, plot),
    },
    areas: [],
    beds: [],
    trees: [],
    structures: [],
  };
  switch (kind) {
    case 'bed':
      return { ...layout, beds: [{ ...row, ...fields }] };
    case 'area':
      return { ...layout, areas: [{ ...row, ...fields }] };
    case 'structure':
      return { ...layout, structures: [{ ...row, ...fields }] };
    case 'tree': {
      const { cx, cy, r } = own.type === 'circle' ? own : { cx: 0, cy: 0, r: 1 };
      return { ...layout, trees: [{ ...row, ...fields, x: cx, y: cy, canopyRadiusCm: r }] };
    }
  }
}

/** What it looks like on the map, turned the way that the map is. */
export const KindPicture = memo(function KindPicture({ kind, plot }: { kind: Kind; plot: Plot }) {
  const turn = useMapStore((s) => s.turn);
  const date = useToday();
  const layout = useMemo(() => pictured(kind, plot), [kind, plot]);
  return <MapPicture layout={layout} size={SIZE_PX} date={date} turn={turn} />;
});
