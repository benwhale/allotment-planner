/**
 * Water needs by rotation group, for a crop whose own figures are missing. The crop files are the
 * only home of real figures; these are middles of the rows in
 * docs/research/03-weather-water-and-frost.md §2.5 (FAO-56 tables 12 and 22, with UK stage lengths
 * estimated).
 */
import type { Crop, RotationGroup } from '../../domain/types';

export type CropWater = Crop['water'];

export const kcFallback: Record<RotationGroup, CropWater> = {
  brassica: water('medium', [0.7, 1.05, 0.95], [30, 40, 50, 20], 45, 0.45, ['hearting up']),
  legume: water('high', [0.5, 1.1, 1.0], [20, 30, 40, 15], 50, 0.45, ['flowering', 'pods filling']),
  allium: water('medium', [0.7, 1.0, 0.8], [30, 45, 70, 30], 30, 0.3, ['bulbs swelling']),
  solanaceae: water('high', [0.55, 1.15, 0.8], [30, 35, 45, 25], 50, 0.35, ['flowering']),
  umbellifer: water('low', [0.6, 1.05, 0.95], [30, 40, 55, 25], 50, 0.35, ['roots swelling']),
  chenopod: water('medium', [0.6, 1.0, 0.95], [20, 25, 30, 10], 45, 0.35, ['leaves filling out']),
  cucurbit: water('high', [0.5, 1.0, 0.8], [20, 30, 40, 15], 60, 0.5, [
    'flowering',
    'fruit swelling',
  ]),
  flexible: water('medium', [0.7, 1.0, 0.95], [20, 25, 25, 10], 30, 0.3, []),
  perennial: water('medium', [0.4, 0.95, 0.75], [30, 40, 90, 45], 50, 0.4, []),
  'green-manure': water('low', [0.4, 1.0, 0.9], [20, 30, 40, 20], 40, 0.5, []),
};

function water(
  need: CropWater['need'],
  kc: CropWater['kc'],
  stageDays: CropWater['stageDays'],
  rootDepthCm: number,
  depletionP: number,
  criticalStages: string[],
): CropWater {
  return { need, kc, stageDays, rootDepthCm, depletionP, criticalStages };
}
