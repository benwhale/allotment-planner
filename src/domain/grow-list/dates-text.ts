/** The dates of a crop as text, for the address of a form that opens with them. */
import { z } from 'zod';
import { PinSchema, PlantingSchema } from '../types';
import type { Dates } from './index';

const DatesSchema = z.object({ plan: PlantingSchema.shape.plan, pinned: z.array(PinSchema) });

export const datesToText = ({ plan, pinned }: Dates): string => JSON.stringify({ plan, pinned });

/** What an address says can be anything, so what does not read as dates is left out. */
export function datesFromText(text: string | null): Dates | undefined {
  if (!text) return undefined;
  try {
    return DatesSchema.safeParse(JSON.parse(text)).data;
  } catch {
    return undefined;
  }
}
