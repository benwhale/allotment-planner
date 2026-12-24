import { useMemo } from 'react';
import { useCatalogue, useRowsWhere } from '@/db';
import type { RotationContext } from '@/domain/rotation';

/** What the rotation rules read about one bed. */
export function useRotationContext(bedId: string): RotationContext | undefined {
  const catalogue = useCatalogue();
  const plantings = useRowsWhere('plantings', 'bedId', bedId);
  const amendments = useRowsWhere('amendments', 'bedId', bedId);
  return useMemo(
    () => catalogue && plantings && amendments && { plantings, amendments, crops: catalogue.crop },
    [catalogue, plantings, amendments],
  );
}
