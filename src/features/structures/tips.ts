/** Where a water butt would earn its keep, in words and as places on the map. */
import { useMemo } from 'react';
import { type Layout, useLayout, useRows } from '@/db';
import { centroid, toldApart } from '@/domain/geometry';
import { nameList } from '@/domain/tasks';
import type { Shape, TaskState } from '@/domain/types';
import { type ButtAdvice, inWords, shareOfRoof, tipWords } from '@/domain/water';
import { useButtAdvice } from '@/services/water';

export interface Tip extends ButtAdvice {
  title: string;
  /** One or two sentences, for beside the map. */
  inShort: string;
  why: string;
  /** What it is about on the map: the place for a butt, or a butt that is there already. */
  place?: Shape;
  /** For a butt that could stand somewhere better: where it is now. */
  from?: { x: number; y: number };
}

/** Undefined while loading, and while nothing `isWanted`. */
export function useTips(isWanted = true): Tip[] | undefined {
  const advice = useButtAdvice(isWanted);
  const layout = useLayout();
  return useMemo(
    () => (layout === null ? [] : layout && advice?.map((tip) => inFull(tip, layout))),
    [advice, layout],
  );
}

/** Those that the user has not turned down. */
export function useOpenTips(isWanted = true): Tip[] | undefined {
  const tips = useTips(isWanted);
  const states = useRows('taskStates');
  return useMemo(() => tips && states && openOnes(tips, states), [tips, states]);
}

/** Those that point at a place, for the map. */
export function usePlaces(): Tip[] | undefined {
  const tips = useOpenTips();
  return useMemo(() => tips?.filter((tip) => tip.place), [tips]);
}

/** What there is to ask or say about a butt that is there already. */
export const useOpenTip = (kind: 'link' | 'move', buttId: string): Tip | undefined =>
  useOpenTips()?.find((tip) => tip.kind === kind && tip.buttId === buttId);

export function openOnes<T extends Pick<Tip, 'key'>>(
  tips: readonly T[],
  states: readonly Pick<TaskState, 'taskKey' | 'state'>[],
): T[] {
  const turnedDown = new Set(states.flatMap((s) => (s.state === 'dismissed' ? s.taskKey : [])));
  return tips.filter((tip) => !turnedDown.has(tip.key));
}

export function inFull(tip: ButtAdvice, layout: Layout): Tip {
  const { spot, roofId, buttId, kind } = tip;
  const { structures } = layout;
  const roof = structures.find((s) => s.id === roofId);
  const butt = structures.find((s) => s.id === buttId);
  const sharing = roof ? shareOfRoof(roof, structures).sharing : [];
  const words = tipWords(tip, {
    roof,
    butt,
    ...(sharing.length > 0 && { sharers: nameList(sharing.map((b) => b.name)) }),
    bed: layout.beds.find((b) => b.id === spot?.nearestBedId)?.name,
    past: spot?.narrows && nameOf(spot.narrows.pastId, layout),
    hasNoBeds: layout.beds.length === 0,
  });
  const place: Shape | undefined = spot
    ? { type: 'circle', cx: spot.at.x, cy: spot.at.y, r: spot.radiusCm }
    : butt?.shape;
  return {
    ...tip,
    ...words,
    ...(place && { place }),
    ...(kind === 'move' && butt && { from: centroid(butt.shape) }),
  };
}

/** What something on the plot is called in the middle of a sentence. */
function nameOf(id: string, { plot, beds, structures, trees, areas }: Layout): string | undefined {
  const structure = structures.find((s) => s.id === id);
  if (structure) return inWords(structure);
  const area = areas.find((a) => a.id === id);
  if (area) return area.name ?? `the ${area.kind}`;
  return [...beds, ...toldApart(trees, plot.northBearingDeg)].find((thing) => thing.id === id)
    ?.name;
}
