/** What is being planted but not saved yet, for the map to show while the sheet is open. */
import { create } from 'zustand';
import { regionToWorld } from '@/domain/geometry';
import { withVariety } from '@/domain/schedule';
import type { Bed, Shape } from '@/domain/types';
import type { PlantLook } from '@/map/types';
import { lookOf, toCome } from './model/looks';
import type { Proposal } from './model/propose';
import { cropLabel } from './model/words';

export interface Preview {
  looks: readonly PlantLook[];
  /** Outlines, in world centimetres. */
  outlines: readonly Shape[];
}

interface PreviewState {
  preview: Preview | null;
  show(preview: Preview | null): void;
}

export const usePreview = create<PreviewState>((set) => ({
  preview: null,
  show: (preview) => set({ preview }),
}));

/** The proposal as it would stand in the bed, half grown. */
export function previewOf(
  { crop, variety, wish, sowings }: Proposal,
  bed: Pick<Bed, 'id' | 'shape'>,
): Preview {
  const grown = withVariety(crop, variety);
  return {
    looks: sowings.map(({ region, fit }, i) => {
      const placed = {
        id: `preview-${i}`,
        region,
        layout: wish.layout,
        plantCount: fit.count,
        rowDirectionDeg: fit.rowDirectionDeg,
        seed: i + 1,
      };
      return lookOf(placed, grown, bed, toCome(grown), cropLabel(crop));
    }),
    outlines: sowings.map(({ region }) => (region ? regionToWorld(bed.shape, region) : bed.shape)),
  };
}
