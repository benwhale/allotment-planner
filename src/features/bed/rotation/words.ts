import { cropNoun } from '@/domain/schedule';
import type { Crop } from '@/domain/types';

const list = new Intl.ListFormat('en-GB');

/** 'carrots and hearting lettuce' */
export const nounList = (crops: readonly Pick<Crop, 'name'>[]): string =>
  list.format([...new Set(crops.map(cropNoun))]);
