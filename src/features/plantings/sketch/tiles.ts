/** The marks of the whole sketch, for the layer that draws them and for the finger that finds them. */
import type { Vec } from '@/domain/geometry';
import { bounds } from '@/domain/geometry';
import type { Bed, Shape } from '@/domain/types';
import { type BedMarks, marksIn, type SeenAs } from '@/map';
import type { LabelNode, PlantLook, Scene } from '@/map/types';
import type { Grown } from '../model/grown';
import { leaderOf } from '../model/mix';
import { groupOf } from './flags';

type Marked = Pick<Grown, 'row' | 'status'>;

/** A crop with a tile of its own. */
export interface TileLook extends PlantLook {
  /** How many other crops are on the tile as well, because they grow among this one. */
  others: number;
}

/** What the marks of a bed stand for. */
export interface MarkedBed extends BedMarks {
  bed: Bed;
  /** The plate with its name, as the map would draw it. */
  label: LabelNode;
  /** The crops that have a tile, by the id of their planting. */
  looks: ReadonlyMap<string, TileLook>;
}

/**
 * What stands for all the plantings that share a tile. Those are the repeat sowings of a crop that
 * are still to come, because they are planned and moved together, or else those that have been made.
 * What grows among a crop is on the tile of that.
 */
export function tileOf(planting: Marked, all: readonly Marked[]): string {
  const { row, status } = leaderOf(planting, all);
  return `${groupOf(row)} ${status === 'planned' ? 'to come' : 'made'}`;
}

/**
 * One tile for each crop that the scene shows in a bed. A crop that is only shown to see where it
 * would go has none.
 */
export function marksOn(
  { layout, plants, nodes }: Pick<Scene, 'layout' | 'plants' | 'nodes'>,
  all: readonly Marked[],
  { hasSigns, ...view }: SeenAs & { hasSigns: boolean },
): MarkedBed[] {
  const tiles = new Map(all.map((planting) => [planting.row.id, tileOf(planting, all)]));
  const guests = new Map(
    all.filter((g) => leaderOf(g, all) !== g).map(({ row }) => [row.id, row.cropId]),
  );
  const labels = new Map(nodes.flatMap((n) => (n.type === 'label' ? [[n.key, n] as const] : [])));
  return layout.beds.flatMap((bed) => {
    const label = labels.get(`bed:${bed.id}:label`);
    if (!label) return [];
    const byTile = new Map<string, PlantLook[]>();
    for (const look of plants) {
      const tile = tiles.get(look.plantingId);
      if (look.bedId !== bed.id || tile === undefined) continue;
      byTile.set(tile, [...(byTile.get(tile) ?? []), look]);
    }
    const looks = new Map<string, TileLook>();
    const crops = [...byTile.values()].map((some) => {
      const first = some.find((look) => !guests.has(look.plantingId)) ?? (some[0] as PlantLook);
      const others = some.flatMap((look) =>
        look === first ? [] : (guests.get(look.plantingId) ?? []),
      );
      const id = first.plantingId;
      looks.set(id, { ...first, others: new Set(others).size });
      return { id, region: some.map(({ region }) => region).reduce(both) };
    });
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
