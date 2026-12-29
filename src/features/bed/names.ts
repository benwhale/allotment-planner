import { useMemo } from 'react';
import { useToday } from '@/app/shell';
import { problemById } from '@/data/problems';
import { useCatalogue, useLayout } from '@/db';
import { toldApart } from '@/domain/geometry';
import type { ReasonNames } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';

/** What the user calls the things that a reason can point at, and which day is today. */
export function useReasonNames(): ReasonNames {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  return useMemo(() => {
    const known = layout ? toldApart(layout.trees, layout.plot.northBearingDeg) : [];
    const trees = new Map(known.map((t) => [t.id, t.name]));
    const areas = new Map(layout?.areas.map((a) => [a.id, a.name]));
    return {
      crop: (id) => catalogue?.crop(id)?.name,
      crops: (id) => {
        const crop = catalogue?.crop(id);
        return crop && cropNoun(crop);
      },
      tree: (id) => trees.get(id),
      area: (id) => areas.get(id),
      problem: (id) => problemById(id)?.name,
      today,
    };
  }, [catalogue, layout, today]);
}
