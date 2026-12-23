/** From what the user taps to litres, which is what gets stored. */
import type { Plot, WateringEvent } from '../types';
import type { BedWater } from './bed-water';
import { EFFICIENCY } from './column';

export type WateringChoice =
  | { kind: 'soak' }
  | { kind: 'light' }
  | { kind: 'cans'; cans: number }
  | { kind: 'litres'; litres: number }
  | { kind: 'minutes'; minutes: number };

/** A quick freshen-up, and the least that a good soak can mean on soil that is nearly full. */
export const LIGHT_MM = 5;

/** The fields of a `WateringEvent` that depend on the choice. */
export function resolveWatering(
  choice: WateringChoice,
  water: Pick<BedWater, 'soakLitres' | 'wateredAreaM2'>,
  defaults: Plot['defaults'],
): Pick<WateringEvent, 'kind' | 'litres' | 'method'> {
  const method = choice.kind === 'minutes' ? 'hose' : defaults.wateringMethod;
  const light = (LIGHT_MM * water.wateredAreaM2) / EFFICIENCY[method];
  const litres = () => {
    switch (choice.kind) {
      case 'soak':
        return Math.max(water.soakLitres, light);
      case 'light':
        return light;
      case 'cans':
        return choice.cans * defaults.canLitres;
      case 'litres':
        return choice.litres;
      case 'minutes':
        return choice.minutes * defaults.hoseLitresPerMin;
    }
  };
  return { kind: choice.kind, litres: Math.max(0, Math.round(litres())), method };
}

/** Whole cans to carry. Nobody carries part of one, but a splash over does not mean another trip. */
export function cansFor(litres: number, canLitres: number): number {
  return litres <= 0 ? 0 : Math.max(1, Math.ceil(litres / canLitres - 0.25));
}
