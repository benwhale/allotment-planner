import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useSheet, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { useCatalogue, useLayout } from '@/db';
import { monthOf } from '@/domain/dates';
import {
  MIDSUMMER,
  midsummerWords,
  shadesInWords,
  sunLevel,
  sunThroughYear,
} from '@/domain/influences';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { More } from '@/ui/More';
import { SunChart } from '@/ui/SunChart';

/** How much sun a bed gets, what keeps the rest off it, and what grows all the same. */
export function SunSection({ target }: SheetProps) {
  const layout = useLayout();
  const today = useToday();
  const { open } = useSheet();
  const bed = layout?.beds.find((b) => b.id === target.id);
  const year = useMemo(() => layout && bed && sunThroughYear(bed, layout), [layout, bed]);
  if (!bed || !year) return <Loading />;
  const shades = shadesInWords(year);
  const isPartShade = sunLevel(year[MIDSUMMER - 1]?.hours ?? 0) === 'part';
  return (
    <div className="flex flex-col gap-5">
      <p>
        {midsummerWords(year)}
        {shades.length === 0 && ' Nothing on your plan shades it.'}
      </p>
      {shades.length > 0 && (
        <SunChart label={`Sun on ${bed.name} in each month`} months={year} month={monthOf(today)} />
      )}
      <p className="text-small">
        An estimate for level ground, from the heights on your plan. What stands outside the plot is
        not in it.
      </p>
      {isPartShade && bed.use === 'annual' && <CropsForPartShade />}
      {shades.length > 0 && (
        <div>
          <h4 className="text-small font-semibold">What stands in the way</h4>
          <List label="What stands in the way">
            {shades.map(({ kind, id, name, words }) => (
              <ListRow key={id} title={name} detail={words} onSelect={() => open({ kind, id })} />
            ))}
          </List>
        </div>
      )}
    </div>
  );
}

/** Those that are sown or planted each year. What stays for good has a bed of its own. */
function CropsForPartShade() {
  const catalogue = useCatalogue();
  const navigate = useNavigate();
  const crops = catalogue?.crops.filter((c) => c.sun === 'part' && c.lifecycle !== 'perennial');
  if (!crops?.length) return null;
  return (
    <More label="Crops for part shade">
      <List label="Crops for part shade">
        {crops.map((crop) => (
          <ListRow
            key={crop.id}
            picture={<CropTile crop={crop} />}
            title={crop.name}
            onSelect={() => navigate(`/crops/${encodeURIComponent(crop.id)}`)}
          />
        ))}
      </List>
    </More>
  );
}
