import { useMemo } from 'react';
import { buildCatalogue, type Catalogue } from '../data/crops';
import { useRows } from './hooks';

/** Built-in crops together with the user's own, live. Undefined while loading. */
export function useCatalogue(): Catalogue | undefined {
  const crops = useRows('customCrops');
  const varieties = useRows('customVarieties');
  return useMemo(
    () => (crops && varieties ? buildCatalogue(crops, varieties) : undefined),
    [crops, varieties],
  );
}
