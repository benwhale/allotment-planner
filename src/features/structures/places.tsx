/**
 * The places for water butts on the map: all of them in the layer "Water butts", and that of a roof
 * or a butt while it is selected. Not yet real is dashed (docs/02-design.md §5.2).
 */
import { type ReactNode, useMemo } from 'react';
import { create } from 'zustand';
import type { MapTool } from '@/app/extensions';
import { usePlotSheet } from '@/app/shell';
import { centroid, distanceToShape, type Vec } from '@/domain/geometry';
import {
  ButtMark,
  cased,
  PlateMark,
  type Scene,
  type SceneNode,
  shownLayerId,
  useMapStore,
} from '@/map';
import { usePlotWater } from '@/services/water';
import { type Tip, useOpenTips, usePlaces, useTips } from './tips';

export const BUTT_LAYER = 'butts';
const PLACE = 'butt-place:';

/** The sheet over the map that tells about one of the places, by its name in the address. */
export const TIP_SHEET = 'water-butt';

/** Which place that is, and how often one has been tapped on the map. */
const useChosen = create<{ key: string | null; taps: number }>(() => ({ key: null, taps: 0 }));

export const choosePlace = (key: string) => useChosen.setState({ key });

/** The map's tools know nothing of sheets. Returns what stops it. */
export const onPlaceTapped = (listener: () => void): (() => void) =>
  useChosen.subscribe((now, before) => {
    if (now.taps !== before.taps) listener();
  });

/** The place that the sheet tells about while it is open: the first one until another is picked. */
export function useChosenPlace(places: readonly Tip[] | undefined): Tip | undefined {
  const { isOpen } = usePlotSheet(TIP_SHEET);
  const key = useChosen((s) => s.key);
  return isOpen ? (places?.find((tip) => tip.key === key) ?? places?.[0]) : undefined;
}

/** 'A', 'B': on the map and in front of the tip, if there are several. Many a bed has a number. */
export const letterOf = (tip: Tip, tips: readonly Tip[]): string | null =>
  tips.length > 1 ? String.fromCharCode(65 + tips.indexOf(tip)) : null;

/** Every place, with the letter of its tip if there are several, and how full each butt is. */
export function useAllPlaces({ layout, structureLooks }: Scene): readonly SceneNode[] {
  const found = usePlaces();
  // Tips change the plot as it is, so there are none on another day.
  const places = useMapStore((s) => s.mode === 'date') ? undefined : found;
  const chosen = useChosenPlace(places);
  const isLoading = usePlotWater().status === 'loading';
  return useMemo(() => {
    if (isLoading) return [];
    const plateOf = (tip: Tip | undefined, shift?: number) => {
      const letter = tip && places && letterOf(tip, places);
      return letter && <PlateMark text={letter} isChosen={tip === chosen} shift={shift} />;
    };
    const butts = layout.structures.filter(({ kind }) => kind === 'waterbutt');
    const levels = butts.map(({ id, shape, butt }): SceneNode => {
      const levelL = structureLooks[id]?.levelL ?? null;
      const asked = places?.find((tip) => tip.kind === 'link' && tip.buttId === id);
      const content = (
        <>
          <ButtMark fill={butt && levelL !== null ? levelL / butt.capacityL : null} />
          {plateOf(asked, -1)}
        </>
      );
      return {
        key: `butt-level:${id}`,
        band: 'badges',
        type: 'mark',
        at: centroid(shape),
        content,
      };
    });
    return [...(places ?? []).flatMap((tip) => placeNodes(tip, plateOf(tip))), ...levels];
  }, [places, chosen, layout.structures, structureLooks, isLoading]);
}

/** While a roof or a butt is selected, the place that its sheet tells about. */
export function useOwnPlace(): readonly SceneNode[] {
  const selected = useMapStore((s) =>
    s.mode === 'view' && s.selection?.kind === 'structure' && shownLayerId(s) !== BUTT_LAYER
      ? s.selection.id
      : undefined,
  );
  const tips = useTips(selected !== undefined);
  const open = useOpenTips(selected !== undefined);
  return useMemo(() => {
    // The sheet of a roof goes on telling where a butt could stand. That of a butt no longer does
    // once the user has turned it down.
    const ofRoof = (tips ?? []).filter((tip) => tip.roofId === selected);
    const ofButt = (open ?? []).filter((tip) => tip.buttId === selected);
    return [...ofRoof, ...ofButt].flatMap((tip) => placeNodes(tip));
  }, [tips, open, selected]);
}

/**
 * A ring as large as the butt, with a mark that can be seen on the whole plot as well, and a line to
 * it from where the butt stands now.
 */
export function placeNodes({ key, spot, place, from }: Tip, mark?: ReactNode): SceneNode[] {
  if (!spot || !place) return [];
  const look = { band: 'overlay' } as const;
  const dashes = { dashPx: [5, 3] };
  const way = from && shortOf(from, spot);
  return [
    ...(way
      ? cased({ ...look, key: `${PLACE}${key}:way`, type: 'path', d: way }, INK, dashes)
      : []),
    ...cased({ ...look, key: `${PLACE}${key}`, type: 'shape', shape: place }, INK, dashes),
    {
      key: `${PLACE}${key}:mark`,
      band: 'badges',
      type: 'mark',
      at: spot.at,
      content: mark ?? <ButtMark fill={null} />,
    },
  ];
}

const INK = 'var(--map-plate-water)';

/** The line ends at the edge of the ring. */
function shortOf(from: Vec, { at, radiusCm }: { at: Vec; radiusCm: number }): string | null {
  const length = Math.hypot(at.x - from.x, at.y - from.y);
  if (length <= radiusCm) return null;
  const share = 1 - radiusCm / length;
  const end = { x: from.x + (at.x - from.x) * share, y: from.y + (at.y - from.y) * share };
  return `M${from.x} ${from.y}L${end.x} ${end.y}`;
}

/** Half of the smallest target for a finger. */
const REACH_PX = 24;

/**
 * A tap on a ring opens the tip about it. A key presses the thing that has the focus, and not what
 * is drawn beside it. The key of the layer has a button for the tips.
 */
export const placeTool: MapTool = {
  id: 'butt-places',
  order: 40,
  isActive: (state) => state.mode === 'view' && shownLayerId(state) === BUTT_LAYER,
  onTap: ({ world, isByKey }, ctx) => {
    if (isByKey) return false;
    const near = ctx.scene.nodes
      .flatMap((node) =>
        node.type === 'shape' && node.key.startsWith(PLACE) && !node.key.endsWith(':casing')
          ? { key: node.key.slice(PLACE.length), cm: distanceToShape(node.shape, world) }
          : [],
      )
      .sort((a, b) => a.cm - b.cm)[0];
    if (!near || near.cm > REACH_PX / ctx.zoom()) return false;
    useChosen.setState(({ taps }) => ({ key: near.key, taps: taps + 1 }));
    return true;
  },
};
