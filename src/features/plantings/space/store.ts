/** The space that is being marked out on the map for the form that is open. */
import { create } from 'zustand';
import type { Bed, Rect } from '@/domain/types';

export interface Marking {
  space: Rect;
  bed: Pick<Bed, 'shape'>;
  onChange(space: Rect): void;
}

export const useMarking = create<{ marking: Marking | null }>(() => ({ marking: null }));
