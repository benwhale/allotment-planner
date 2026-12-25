import type { MapLayer } from '@/app/extensions';
import { useMapStore } from '@/map';
import { SegmentedControl } from '@/ui/SegmentedControl';

const NATURAL = 'natural';

/** The layers that can be chosen, for the map and for the list alike. */
export const choicesIn = (layers: readonly MapLayer[]): MapLayer[] =>
  layers.filter((layer) => layer.kind !== 'always');

/** What the plot is shown for: as it looks, or one thing about every bed. */
export function LayerChoice({ label, layers }: { label: string; layers: readonly MapLayer[] }) {
  const layerId = useMapStore((s) => s.layerId);
  return (
    <SegmentedControl
      showLabel
      label={label}
      value={layers.find(({ id }) => id === layerId)?.id ?? NATURAL}
      options={[
        { value: NATURAL, label: 'Natural' },
        ...layers.map(({ id, label }) => ({ value: id, label })),
      ]}
      onChange={(id) => useMapStore.getState().setLayer(id === NATURAL ? null : id)}
    />
  );
}
