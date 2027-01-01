import { type HistoryCrop, nounList, type RotationContext } from '@/domain/rotation';

/** 'leeks and garlic' */
export const cropWords = (crops: readonly HistoryCrop[], ctx: RotationContext): string =>
  nounList(crops.map(({ cropId }) => (cropId && ctx.crops(cropId)) || { name: 'Green manure' }));
