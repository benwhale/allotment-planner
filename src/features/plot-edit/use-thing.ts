import { type Layout, useLayout } from '@/db';
import { type MapTarget, useMapStore } from '@/map';
import { type Thing, thingOf } from './thing';

/** A thing as it is drawn now, which may be ahead of what is stored. Null when it is gone. */
export function useThing(target: MapTarget): { thing: Thing; layout: Layout } | null {
  const layout = useLayout();
  const draft = useMapStore((s) => s.drafts[target.id]);
  const thing = layout ? thingOf(layout, target) : null;
  if (!layout || !thing) return null;
  return { layout, thing: draft ? { ...thing, shape: draft } : thing };
}
