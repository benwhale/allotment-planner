import { List, RotateCcw, RotateCw } from 'lucide-react';
import { useLayoutEffect } from 'react';
import type { MapLayer } from '@/app/extensions';
import { ScreenSheet } from '@/app/shell';
import { useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { SwitchRow } from '@/ui/Fields';
import { choicesIn, LayerChoice } from './LayerChoice';
import { switchGrid } from './use-grid';
import { turnMap } from './use-turn';

/**
 * How the plot is looked at: what is shown on it, the metre grid, which way round it lies, or not
 * as a map at all. The map stays in sight and shows at once what each choice does.
 */
export function ViewSheet({
  open,
  onClose,
  layers,
  onShowList,
}: {
  open: boolean;
  onClose: () => void;
  layers: readonly MapLayer[];
  onShowList: () => void;
}) {
  const hasGrid = useMapStore((s) => s.hasGrid);
  // The list is about today.
  const hasList = useMapStore((s) => s.mode !== 'date');
  const choices = choicesIn(layers);
  useLayoutEffect(() => {
    if (!open) return;
    const { setShowsWhole } = useMapStore.getState();
    setShowsWhole(true);
    return () => setShowsWhole(false);
  }, [open]);

  return (
    <ScreenSheet open={open} onClose={onClose} title="View">
      {/* Low, so that the plot has room above it: two rows, or one where there is the width. */}
      <div className="@container">
        <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
          {choices.length > 0 && (
            <div className="min-w-0 basis-full @xl:mr-4 @xl:flex-1">
              <LayerChoice label="Show on the map" layers={choices} />
            </div>
          )}
          <SwitchRow label="Metre grid" checked={hasGrid} onChange={switchGrid} />
          <div className="flex gap-1 @xs:gap-2">
            <IconButton
              raised
              icon={RotateCcw}
              label="Turn the plot left"
              word="Left"
              onClick={() => turnMap('left')}
            />
            <IconButton
              raised
              icon={RotateCw}
              label="Turn the plot right"
              word="Right"
              onClick={() => turnMap('right')}
            />
            {hasList && (
              <IconButton
                raised
                icon={List}
                label="Show as a list"
                word="List"
                onClick={onShowList}
              />
            )}
          </div>
        </div>
      </div>
    </ScreenSheet>
  );
}
