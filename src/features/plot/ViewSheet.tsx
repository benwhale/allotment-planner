import { List, RotateCcw, RotateCw } from 'lucide-react';
import { useLayoutEffect } from 'react';
import type { MapLayer } from '@/app/extensions';
import { ScreenSheet } from '@/app/shell';
import { useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { SwitchRow } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { switchGrid } from './use-grid';
import { turnMap } from './use-turn';

const NATURAL = 'natural';

/**
 * How the plot is looked at: what is shown on it, the metre grid, which way round it lies, or not
 * as a map at all. The map stays in sight above it and shows at once what each choice does.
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
  const layerId = useMapStore((s) => s.layerId);
  const hasGrid = useMapStore((s) => s.hasGrid);
  const choices = layers.filter((layer) => layer.kind !== 'always');
  const chosen = choices.find((layer) => layer.id === layerId);
  useLayoutEffect(() => {
    if (!open) return;
    const { setShowsWhole } = useMapStore.getState();
    setShowsWhole(true);
    return () => setShowsWhole(false);
  }, [open]);

  return (
    <ScreenSheet open={open} onClose={onClose} title="View">
      <div className="@container">
        {/* In two columns on a phone on its side, where a tall sheet would hide the plot. */}
        <div className="grid gap-4 @xl:grid-cols-2">
          {choices.length > 0 && (
            <div className="min-w-0 @xl:col-span-2">
              <SegmentedControl
                showLabel
                label="Show on the map"
                value={chosen?.id ?? NATURAL}
                options={[
                  { value: NATURAL, label: 'Natural' },
                  ...choices.map(({ id, label }) => ({ value: id, label })),
                ]}
                onChange={(id) => useMapStore.getState().setLayer(id === NATURAL ? null : id)}
              />
            </div>
          )}
          <SwitchRow
            label="Metre grid"
            detail="A line every metre, a stronger one every 5 m"
            checked={hasGrid}
            onChange={switchGrid}
          />
          <fieldset className="min-w-0">
            <legend className="mb-1 text-small font-semibold">Turn the plot</legend>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                icon={RotateCcw}
                className="flex-1"
                onClick={() => turnMap('left')}
              >
                Left
              </Button>
              <Button
                variant="secondary"
                icon={RotateCw}
                className="flex-1"
                onClick={() => turnMap('right')}
              >
                Right
              </Button>
            </div>
          </fieldset>
          <Button variant="secondary" block icon={List} onClick={onShowList}>
            Show as a list
          </Button>
        </div>
      </div>
    </ScreenSheet>
  );
}
