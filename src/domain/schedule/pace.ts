/** What brings a crop on: warmth, for most of them, but not where nobody knows how warm it is. */
import type { Cover, CropMethod } from '../types';
import type { Growing } from '../weather/warmth';
import { type CropChoice, withVariety } from './crop';

/** Under glass it is warmer than any forecast says, and nobody knows by how much. */
const LIKE_OUTSIDE: readonly Cover[] = ['open', 'mesh', 'fleece', 'cloche'];

/** From what warmth a crop grows when the library does not say (research 10 §5.2). */
const TENDER_BASE_C = 10;
const HARDY_BASE_C = 4.4;

export function growingOf({ crop, variety }: Pick<CropChoice, 'crop' | 'variety'>): Growing {
  if (crop.thermal) return crop.thermal;
  const isTender = withVariety(crop, variety).hardiness === 'tender';
  return { baseC: isTender ? TENDER_BASE_C : HARDY_BASE_C };
}

/** Whether the weather reaches what stands under a cover. */
export const isLikeOutside = (cover: Cover = 'open'): boolean => LIKE_OUTSIDE.includes(cover);

/** Only a crop that warmth brings on goes by the weather, and only where the weather reaches it. */
export const goesByWarmth = (
  { pace = 'warmth' }: Pick<CropMethod, 'pace'>,
  { cover }: { cover?: Cover | undefined },
): boolean => pace === 'warmth' && isLikeOutside(cover);
