import { useEffect, useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useRow } from '@/db';
import type { Crop } from '@/domain/types';
import { useMapStore } from '@/map';
import { Loading } from '@/ui/EmptyState';
import { useGrowing, usePlantings, useRecords } from '../data';
import { placeIn } from '../model/grown';
import { CropPicker } from './CropPicker';
import { PlantForm } from './PlantForm';

/**
 * Plants something in a bed: first which crop, then everything else on one screen. The address
 * holds the crop, so that other features can open the form filled in:
 * `#/plot/bed/<id>?do=plant&crop=leek&variety=musselburgh`.
 */
export function PlantAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const bed = useRow('beds', target.id);
  const all = usePlantings();
  const growing = useGrowing();
  const records = useRecords();
  const place = useMemo(
    () => (bed && all && growing ? placeIn(bed, all, growing) : undefined),
    [bed, all, growing],
  );

  // The bed stays in sight above the sheet, which grows to make room for the choices. They are still
  // here while the sheet slides away, when the bed is not selected any more.
  const shape = bed?.shape;
  const isSelected = useMapStore((s) => s.selection?.id === target.id);
  const covered = useMapStore((s) => s.insets.bottom);
  // biome-ignore lint/correctness/useExhaustiveDependencies: moves the map again as the sheet grows
  useEffect(() => {
    if (shape && isSelected) useMapStore.getState().reveal(shape, { zoom: true });
  }, [shape, isSelected, covered]);

  if (!bed || !place || !growing || !records) return <Loading />;

  const crop = growing.catalogue.crop(params.get('crop') ?? '');
  const choose = (next: Crop | null, varietyId?: string) => {
    const to = new URLSearchParams(params);
    for (const key of ['crop', 'variety']) to.delete(key);
    if (next) to.set('crop', next.id);
    if (varietyId) to.set('variety', varietyId);
    // The sheet keeps its place in the history in the state.
    setParams(to, { replace: true, state });
  };
  if (!crop) {
    return (
      <CropPicker
        bedId={bed.id}
        catalogue={growing.catalogue}
        place={place}
        records={records}
        onPick={choose}
      />
    );
  }
  return (
    <PlantForm
      key={crop.id}
      bed={bed}
      crop={crop}
      varietyId={params.get('variety') ?? undefined}
      place={place}
      records={records}
      onChangeCrop={() => choose(null)}
      onSaved={onDone}
    />
  );
}
