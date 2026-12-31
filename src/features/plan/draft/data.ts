/** What the draft of a season is worked out from, and what it comes to, kept up to date. */
import { useMemo, useRef } from 'react';
import { useToday } from '@/app/shell';
import { problemById } from '@/data/problems';
import { useCatalogue, useLayout, useRows } from '@/db';
import { yearOf } from '@/domain/dates';
import type { ReasonNames } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { type DraftInput, type Drafting, drafting, type SuggestInput } from '@/domain/suggest';
import type { TaskState } from '@/domain/types';
import type { MapLayout } from '@/map';
import { usePlotRecords } from '@/services/plan';
import { useFrostDates, useUsualWarmth } from '@/services/weather';

export interface Drafted extends Drafting {
  input: DraftInput & Pick<SuggestInput, 'crops' | 'packets'>;
  taskStates: readonly TaskState[];
  layout: MapLayout;
  /** What its owner calls what the reasons are about. */
  names: ReasonNames;
}

/** Undefined while loading. */
export function useDraft(season: number): Drafted | undefined {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const items = useRows('growItems');
  const packets = useRows('seedPackets');
  const taskStates = useRows('taskStates');
  const crops = catalogue?.crops;
  const records = usePlotRecords(catalogue);
  const frost = useFrostDates(yearOf(today));
  const warmth = useUsualWarmth();
  const input = useMemo(
    () =>
      items && records && packets && crops
        ? { items, records, packets, crops, season, frost, today, warmth }
        : undefined,
    [items, records, packets, crops, season, frost, today, warmth],
  );
  const names = useMemo((): ReasonNames | undefined => {
    if (!layout || !catalogue) return undefined;
    const named = [...layout.trees, ...layout.areas, ...layout.structures];
    const nameOf = new Map(named.map(({ id, name }) => [id, name]));
    const find = (id: string) => nameOf.get(id);
    return {
      crops: (id) => {
        const crop = catalogue.crop(id);
        return crop && cropNoun(crop);
      },
      tree: find,
      area: find,
      structure: find,
      problem: (id) => problemById(id)?.name,
      year: season,
      today,
    };
  }, [layout, catalogue, season, today]);
  const last = useRef<Drafting['groundwork']>(undefined);
  const now = useMemo(() => {
    if (!input) return undefined;
    const made = drafting(input, last.current);
    last.current = made.groundwork;
    return made;
  }, [input]);
  return useMemo(
    // Assigned to, and not copied, so that the draft is still worked out only when it is asked for.
    () =>
      now && input && layout && names && taskStates
        ? Object.assign(now, { input, layout, names, taskStates })
        : undefined,
    [now, input, layout, names, taskStates],
  );
}
