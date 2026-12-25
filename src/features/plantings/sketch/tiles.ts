/** The marks of the whole sketch, for the layer that draws them and for the finger that finds them. */
import type { Vec } from '@/domain/geometry';
import { bounds } from '@/domain/geometry';
import type { Bed, Planting, Shape } from '@/domain/types';
import type { LabelNode, PlantLook, Scene } from '@/map/types';
import { type BedMarks, marksIn, type View } from './marks';

/** What the marks of a bed stand for. */
export interface MarkedBed extends BedMarks {
  bed: Bed;
  /** The plate with its name, as the map would draw it. */
  label: LabelNode;
  /** The crops that have a tile, by the id of their planting. */
  looks: ReadonlyMap<string, PlantLook>;
}

type InSeries = Pick<Planting, 'id' | 'successionGroupId'>;

/**
 * One tile for each crop that the scene shows in a bed. Repeat sowings of a crop share one, because
 * they are planned and moved together. A crop that is only shown to see where it would go has none.
 */
export function marksOn(
  { layout, plants, nodes }: Pick<Scene, 'layout' | 'plants' | 'nodes'>,
  rows: readonly InSeries[],
  { hasSigns, ...view }: View & { hasSigns: boolean },
): MarkedBed[] {
  const series = new Map(rows.map((row) => [row.id, row.successionGroupId ?? row.id]));
  const labels = new Map(nodes.flatMap((n) => (n.type === 'label' ? [[n.key, n] as const] : [])));
  return layout.beds.flatMap((bed) => {
    const label = labels.get(`bed:${bed.id}:label`);
    if (!label) return [];
    const looks = new Map<string, PlantLook>();
    const grounds = new Map<string, Shape | undefined>();
    const first = new Map<string, string>();
    for (const look of plants) {
      const group = series.get(look.plantingId);
      if (look.bedId !== bed.id || group === undefined) continue;
      const id = first.get(group) ?? look.plantingId;
      const isNew = id === look.plantingId;
      first.set(group, id);
      if (isNew) looks.set(id, look);
      grounds.set(id, isNew ? look.region : both(grounds.get(id), look.region));
    }
    const crops = [...looks.keys()].map((id) => ({ id, region: grounds.get(id) }));
    return [{ bed, label, looks, ...marksIn(bed, label, crops, { ...view, hasSign: hasSigns }) }];
  });
}

/** The ground of two sowings. One without a ground of its own has all of the bed. */
function both(a: Shape | undefined, b: Shape | undefined): Shape | undefined {
  if (!a || !b) return undefined;
  const [p, q] = [bounds(a), bounds(b)];
  const [x, y] = [Math.min(p.x, q.x), Math.min(p.y, q.y)];
  const [right, bottom] = [Math.max(p.x + p.w, q.x + q.w), Math.max(p.y + p.h, q.y + q.h)];
  return { type: 'rect', x, y, w: right - x, h: bottom - y };
}

/** A finger can be this far off the middle of a tile. */
const REACH_PX = 24;

/** The planting whose tile is nearest to a place on the plot, if one is within reach there. */
export function tileAt(marks: readonly MarkedBed[], at: Vec, zoom: number): string | null {
  const near = marks
    .flatMap(({ tiles }) => tiles)
    .map(({ id, x, y }) => ({ id, px: Math.hypot(x - at.x, y - at.y) * zoom }))
    .filter(({ px }) => px <= REACH_PX)
    .sort((a, b) => a.px - b.px);
  return near[0]?.id ?? null;
}
