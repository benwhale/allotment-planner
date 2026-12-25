import { X } from 'lucide-react';
import type { MapLayer } from '@/app/extensions';
import { shownLayerId, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';

/** Says what the layer is that is on, and what its marks mean. The cross takes it off the map. */
export function LayerKey({
  layers,
  onHide,
}: {
  layers: readonly MapLayer[];
  /** All of this has gone then, and the focus has to go somewhere. */
  onHide?: () => void;
}) {
  const layerId = useMapStore(shownLayerId);
  const layer = layers.find(({ id, kind }) => kind !== 'always' && id === layerId);
  if (!layer) return null;
  const { label, Legend } = layer;
  return (
    <div className="flex items-start gap-2 border-b-(length:--stroke) border-rule pr-1 pb-1 pl-4">
      <div className="flex min-h-12 min-w-0 flex-1 flex-col justify-center">
        <p className="font-semibold">{label}</p>
        {Legend && <Legend />}
      </div>
      <IconButton
        icon={X}
        label={`Hide ${label}`}
        onClick={() => {
          useMapStore.getState().setLayer(null);
          onHide?.();
        }}
      />
    </div>
  );
}
