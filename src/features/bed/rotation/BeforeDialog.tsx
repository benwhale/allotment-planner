import { useState } from 'react';
import { useToday } from '@/app/shell';
import type { RotationContext } from '@/domain/rotation';
import type { Bed } from '@/domain/types';
import { Dialog } from '@/ui/Dialog';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { PastCrops } from './PastCrops';
import { pastSeasons } from './remembered';

/** Fills in the years before the app for one bed. */
export function BeforeDialog({
  bed,
  ctx,
  open,
  onClose,
}: {
  bed: Bed;
  ctx: RotationContext;
  open: boolean;
  onClose: () => void;
}) {
  const seasons = pastSeasons(useToday());
  const [season, setSeason] = useState(seasons[0] ?? 0);
  return (
    <Dialog open={open} onClose={onClose} title={`What grew in ${bed.name}?`}>
      <div className="flex flex-col gap-5">
        <SegmentedControl
          label="Year"
          value={String(season)}
          options={seasons.map((year) => ({ value: String(year), label: String(year) }))}
          onChange={(year) => setSeason(Number(year))}
        />
        <PastCrops key={season} bed={bed} season={season} ctx={ctx} />
      </div>
    </Dialog>
  );
}
