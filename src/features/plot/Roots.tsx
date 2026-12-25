import { useEffect, useMemo } from 'react';
import { create } from 'zustand';
import type { SheetProps } from '@/app/extensions';
import { useExtensions, useSheet } from '@/app/shell';
import { useLayout } from '@/db';
import { rootZones } from '@/domain/influences';
import {
  cased,
  grow,
  RootsKey,
  type Scene,
  type SceneNode,
  shownLayerId,
  useMapStore,
} from '@/map';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { drinkersOf } from './roots';

/** The bed whose sheet has the lines on. They cross half the plot, so nobody gets them unasked. */
const useAsked = create<{ bedId: string | null }>(() => ({ bedId: null }));

/** Whether the layer that is on has the roots of everything. */
function useShowsAll(): boolean {
  const layerId = useMapStore(shownLayerId);
  return useExtensions('mapLayers').some((l) => l.id === layerId && l.showsRoots);
}

/**
 * How far roots reach, as dashed lines: those of the tree or hedge that is selected, of all that
 * drink from the selected bed once its sheet is asked for them, or of every one while a layer has
 * them.
 */
export function useRootLines({ layout }: Scene): readonly SceneNode[] {
  const selection = useMapStore((s) => s.selection);
  const showsAll = useShowsAll();
  const isAsked = useAsked(({ bedId }) => bedId !== null && bedId === selection?.id);
  return useMemo(() => {
    const ofBed = (id: string) => drinkersOf(id, layout).map(({ zone }) => zone.id);
    const drinking =
      selection?.kind === 'bed' ? (isAsked ? ofBed(selection.id) : []) : [selection?.id];
    return rootZones(layout)
      .filter((zone) => showsAll || drinking.includes(zone.id))
      .flatMap((zone) =>
        cased(
          {
            key: `roots:${zone.id}`,
            band: 'zones',
            type: 'shape',
            shape: grow(zone.shape, zone.spreadCm),
          },
          'var(--map-plate-water)',
          { dashPx: [8, 6] },
        ),
      );
  }, [layout, selection, showsAll, isAsked]);
}

function useDrinkers({ id }: SheetProps['target']) {
  const layout = useLayout();
  return useMemo(() => (layout ? drinkersOf(id, layout) : []), [layout, id]);
}

/** One line, however many there are: "Apple tree and Plum tree", "Apple tree and 2 more". */
export const namesOf = (names: readonly string[]): string =>
  names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(' and ');

/** Beside the line as it is on the map, so that it explains itself. A tap draws it there. */
export function RootsPeek({ target }: SheetProps) {
  const drinkers = useDrinkers(target);
  const showsAll = useShowsAll();
  const isAsked = useAsked(({ bedId }) => bedId === target.id);
  useEffect(() => () => useAsked.setState({ bedId: null }), []);
  if (drinkers.length === 0) return null;
  const names = namesOf(drinkers.map(({ zone }) => zone.name));
  if (showsAll) {
    return (
      <p className="flex items-center gap-2 text-small">
        <RootsKey />
        <span className="min-w-0 flex-1 truncate">Roots of {names}</span>
      </p>
    );
  }
  return (
    <Button
      variant="quiet"
      className="-ml-4 max-w-[calc(100%+2rem)] justify-start self-start text-small"
      onClick={() => useAsked.setState({ bedId: isAsked ? null : target.id })}
    >
      <RootsKey />
      <span className="min-w-0 truncate">
        {isAsked ? 'Hide' : 'Show'} roots of {names}
      </span>
    </Button>
  );
}

/** To the nearest 5%, because it is an estimate. */
export function shareWords(sharePct: number): string {
  const about = Math.round(sharePct / 5) * 5;
  return `${about > 0 ? `About ${about}%` : 'Less than 5%'} of the water`;
}

/** What drinks from a bed. The bed feature tells the other side, on the sheet of the tree or hedge. */
export function RootsSection({ target }: SheetProps) {
  const drinkers = useDrinkers(target);
  const { open } = useSheet();
  // Roots can reach a bed and take less than is worth a mention.
  if (drinkers.length === 0) return <p>Trees and hedges take next to no water from this bed.</p>;
  return (
    <>
      <p>They reach into this bed, and take part of the water that it loses in summer.</p>
      <List>
        {drinkers.map(({ zone, sharePct }) => (
          <ListRow
            key={zone.id}
            title={zone.name}
            detail={shareWords(sharePct)}
            onSelect={() => open({ kind: zone.kind === 'tree' ? 'tree' : 'area', id: zone.id })}
          />
        ))}
      </List>
    </>
  );
}
