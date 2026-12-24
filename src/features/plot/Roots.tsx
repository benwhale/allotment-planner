import { useMemo } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useExtensions, useSheet } from '@/app/shell';
import { useLayout, useSetting } from '@/db';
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
import { List, ListRow } from '@/ui/Card';
import { formatLength } from '@/ui/format';
import { drinkersAt } from './roots';

/**
 * How far roots reach, as dashed lines: those of the tree or hedge that is selected, of all that
 * drink from the selected bed, or of every one while a layer asks for them.
 */
export function useRootLines({ layout }: Scene): readonly SceneNode[] {
  const selection = useMapStore((s) => s.selection);
  const layerId = useMapStore(shownLayerId);
  const showsAll = useExtensions('mapLayers').some((l) => l.id === layerId && l.showsRoots);
  return useMemo(() => {
    const drinking =
      selection?.kind === 'bed'
        ? drinkersAt(selection, layout.beds, layout).map(({ zone }) => zone.id)
        : [selection?.id];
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
  }, [layout, selection, showsAll]);
}

function useDrinkers(target: SheetProps['target']) {
  const layout = useLayout();
  return useMemo(() => (layout ? drinkersAt(target, layout.beds, layout) : []), [layout, target]);
}

/** One line, however many there are: "Apple tree and Plum tree", "Apple tree and 2 more". */
export const namesOf = (names: readonly string[]): string =>
  names.length > 2 ? `${names[0]} and ${names.length - 1} more` : names.join(' and ');

/** Beside the line as it is on the map, so that it explains itself. */
export function RootsPeek({ target }: SheetProps) {
  const drinkers = useDrinkers(target);
  const reach = useReach(target);
  const words =
    target.kind === 'bed'
      ? drinkers.length > 0 && `Roots of ${namesOf(drinkers.map(({ zone }) => zone.name))}`
      : reach && `Roots, ${reach} past the leaves`;
  if (!words) return null;
  return (
    <p className="flex items-center gap-2 text-small">
      <RootsKey />
      <span className="min-w-0 flex-1 truncate">{words}</span>
    </p>
  );
}

function useReach({ id }: SheetProps['target']): string | null {
  const layout = useLayout();
  const unit = useSetting('lengthUnit') ?? 'm';
  const zone = layout && rootZones(layout).find((z) => z.id === id);
  if (!zone) return null;
  // To the nearest half metre: nobody has seen where they end.
  return `about ${formatLength(Math.max(50, Math.round(zone.spreadCm / 50) * 50), unit)}`;
}

/** To the nearest 5%, because it is an estimate. */
export function shareWords(sharePct: number): string {
  const about = Math.round(sharePct / 5) * 5;
  return `${about > 0 ? `About ${about}%` : 'Less than 5%'} of the water`;
}

/** What drinks from a bed, or the beds that a tree or hedge drinks from. */
export function RootsSection({ target }: SheetProps) {
  const drinkers = useDrinkers(target);
  const { open } = useSheet();
  const isBed = target.kind === 'bed';
  if (drinkers.length === 0) {
    // Roots can reach a bed and take less than is worth a mention.
    return (
      <p>
        {isBed
          ? 'Trees and hedges take next to no water from this bed.'
          : 'Takes next to no water from your beds.'}
      </p>
    );
  }
  return (
    <>
      <p>
        {isBed
          ? 'They reach in as far as the dashed lines on the map, and take part of the water that this bed loses in summer.'
          : 'They reach as far as the dashed line on the map, and take part of the water that these beds lose in summer.'}
      </p>
      <List>
        {drinkers.map(({ zone, bed, sharePct }) => (
          <ListRow
            key={`${zone.id}:${bed.id}`}
            title={isBed ? zone.name : bed.name}
            detail={shareWords(sharePct)}
            onSelect={() =>
              open(
                isBed
                  ? { kind: zone.kind === 'tree' ? 'tree' : 'area', id: zone.id }
                  : { kind: 'bed', id: bed.id },
              )
            }
          />
        ))}
      </List>
    </>
  );
}
