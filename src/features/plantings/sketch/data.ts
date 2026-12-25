/** Everything that the sketch goes by, kept up to date. */
import { useMemo } from 'react';
import type { Catalogue } from '@/data/crops';
import { useLayout, useRows } from '@/db';
import type { PlotRecords } from '@/domain/grow-list/beds';
import { type PlanRows, type SeasonList, seasonList } from '@/domain/grow-list/season';
import { statusOf } from '@/domain/schedule';
import type { PacketBox } from '@/domain/seeds';
import { isForBeds } from '@/domain/spacing';
import type { Plot } from '@/domain/types';
import { usePlanRows, usePlotRecords } from '@/services/plan';
import { useGrowing, usePacketBox, usePlantings, useRecords } from '../data';
import type { Records } from '../model/advice';
import type { Growing } from '../model/grown';
import type { Sketched } from './hand';

export interface Now extends Sketched {
  growing: Growing & { catalogue: Catalogue };
  plot: Plot;
  /** For ranking the beds. */
  records: PlotRecords;
  /** For the advice about a plan. */
  advice: Records;
  /** For the packet that a plan is started from. */
  box: PacketBox;
  rows: PlanRows;
}

/** Undefined while loading. */
export function useNow(): Now | undefined {
  const growing = useGrowing();
  const all = usePlantings();
  const items = useRows('growItems');
  const layout = useLayout();
  const records = usePlotRecords(growing?.catalogue);
  const advice = useRecords();
  const box = usePacketBox();
  const rows = usePlanRows();
  return useMemo(() => {
    if (!growing || !all || !items || !layout || !records || !advice || !box || !rows) {
      return undefined;
    }
    const { plot, beds } = layout;
    return { growing, all, items, beds, plot, records, advice, box, rows };
  }, [growing, all, items, layout, records, advice, box, rows]);
}

/** The list of a season, without the trees, which are planted on the plot itself. */
export function useSeason(
  { rows, growing }: Pick<Now, 'rows' | 'growing'>,
  season: number,
): SeasonList {
  return useMemo(() => {
    const { catalogue, frost, today } = growing;
    const lookup = { crop: catalogue.crop, variety: catalogue.variety, frost, today };
    const { wishes, homeless, inBeds } = seasonList(rows, season, lookup);
    return {
      wishes: wishes.filter(({ crop }) => isForBeds(crop)),
      // What has been sown already gets its bed from its own screen.
      homeless: homeless.filter(
        ({ row, crop, variety }) =>
          isForBeds(crop) && statusOf(row, today, crop, variety) === 'planned',
      ),
      inBeds,
    };
  }, [rows, growing, season]);
}
