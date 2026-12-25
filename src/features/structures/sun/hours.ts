import type { Layout } from '@/db';
import { type BedSun, sunOnBed } from '@/domain/influences';

type Around = Pick<Layout, 'plot' | 'beds' | 'trees' | 'areas' | 'structures'>;

const known = new WeakMap<Around, Map<number, ReadonlyMap<string, BedSun>>>();

/** The sun on every bed in a month, by bed id. Worked out once for each layout. */
export function sunOnBeds(layout: Around, month: number): ReadonlyMap<string, BedSun> {
  const months = known.get(layout) ?? new Map<number, ReadonlyMap<string, BedSun>>();
  known.set(layout, months);
  const sun =
    months.get(month) ?? new Map(layout.beds.map((bed) => [bed.id, sunOnBed(bed, layout, month)]));
  months.set(month, sun);
  return sun;
}
