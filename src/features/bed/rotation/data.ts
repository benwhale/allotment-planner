import { useMemo } from 'react';
import { useCatalogue, useRowsWhere } from '@/db';
import type { RotationContext } from '@/domain/rotation';
import { usePlantings } from '../plantings';

/** What the rotation rules read about one bed. */
export function useRotationContext(bedId: string): RotationContext | undefined {
  const catalogue = useCatalogue();
  const all = usePlantings();
  const amendments = useRowsWhere('amendments', 'bedId', bedId);
  return useMemo(() => {
    const plantings = all?.filter((p) => p.bedId === bedId);
    return catalogue && plantings && amendments && { plantings, amendments, crops: catalogue.crop };
  }, [catalogue, all, amendments, bedId]);
}
