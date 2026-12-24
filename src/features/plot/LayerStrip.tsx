import type { MapLayer } from '@/app/extensions';
import { useMapStore } from '@/map';
import { SegmentedControl } from '@/ui/SegmentedControl';

const NATURAL = 'natural';

/** One way of looking at the plot at a time, and the key to its colours while one is on. */
export function LayerStrip({ layers }: { layers: readonly MapLayer[] }) {
  const layerId = useMapStore((s) => s.layerId);
  const choices = layers.filter((layer) => layer.kind !== 'always');
  if (choices.length === 0) return null;
  const chosen = choices.find((layer) => layer.id === layerId);
  return (
    <div className="flex flex-col gap-2 border-b-(length:--stroke) border-rule px-4 pb-3">
      <SegmentedControl
        label="Show on the map"
        value={chosen?.id ?? NATURAL}
        options={[
          { value: NATURAL, label: 'Natural' },
          ...choices.map(({ id, label }) => ({ value: id, label })),
        ]}
        onChange={(id) => useMapStore.getState().setLayer(id === NATURAL ? null : id)}
      />
      {chosen?.Legend && <chosen.Legend />}
    </div>
  );
}
