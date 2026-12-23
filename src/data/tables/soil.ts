/**
 * Soil water-holding defaults. Mid-range of FAO-56 table 19, as set out in
 * docs/research/03-weather-water-and-frost.md §2.5. Rows marked `estimate` have no direct source.
 */
import type { SoilType } from '../../domain/types';

export interface SoilDefaults {
  label: string;
  /** What it feels like in the hand, for choosing without a test. */
  hint: string;
  /** Available water capacity: mm of water per metre of depth. */
  awcMmPerM: number;
  estimate?: true;
}

export const soils: Record<SoilType, SoilDefaults> = {
  sand: { label: 'Sand', hint: 'Gritty, falls apart, drains fast', awcMmPerM: 80 },
  'sandy-loam': {
    label: 'Sandy loam',
    hint: 'Gritty but holds together when squeezed',
    awcMmPerM: 130,
  },
  loam: { label: 'Loam', hint: 'Dark, crumbly, easy to dig', awcMmPerM: 155 },
  'clay-loam': {
    label: 'Clay loam',
    hint: 'Rolls into a sausage, sticky when wet',
    awcMmPerM: 160,
    estimate: true,
  },
  clay: { label: 'Clay', hint: 'Heavy, shiny when smeared, cracks when dry', awcMmPerM: 160 },
  silt: { label: 'Silt', hint: 'Silky, forms a crust after rain', awcMmPerM: 170 },
  'compost-mix': {
    label: 'Compost mix',
    hint: 'Bought-in or home-made raised bed filling',
    awcMmPerM: 200,
    estimate: true,
  },
};
