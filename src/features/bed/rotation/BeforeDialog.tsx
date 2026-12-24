import { useMemo, useState } from 'react';
import { useToday } from '@/app/shell';
import { searchCrops } from '@/data/crops';
import { repo, useCatalogue } from '@/db';
import { type RotationContext, rotationGroups } from '@/domain/rotation';
import type { Bed, Crop } from '@/domain/types';
import { Chip } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { SearchField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { cropsByGroup, isRemembered, pastSeasons, rememberedCrop } from './remembered';
import { nounList } from './words';

/** Fills in the years before the app: a tap for each crop, another to take it back. */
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
  const today = useToday();
  const catalogue = useCatalogue();
  const seasons = pastSeasons(today);
  const [season, setSeason] = useState(seasons[0] ?? 0);
  const [query, setQuery] = useState('');
  const groups = useMemo(() => cropsByGroup(catalogue?.crops ?? []), [catalogue]);
  const all = groups.flatMap((g) => g.crops);
  const isSearch = query.trim() !== '';
  const found = isSearch ? searchCrops(all, query).map((match) => match.crop) : [];

  const grew = ctx.plantings.filter((p) => p.seasonYear === season);
  const remembered = new Map(grew.filter(isRemembered).map((p) => [p.cropId, p.id]));
  const known = new Set(grew.filter((p) => !isRemembered(p)).map((p) => p.cropId));
  const knownCrops = [...known].flatMap((id) => ctx.crops(id) ?? []);

  const toggle = async (crop: Crop) => {
    const plantingId = remembered.get(crop.id);
    await (plantingId
      ? repo.remove('plantings', plantingId, 'Past crop')
      : repo.add('plantings', rememberedCrop(bed, crop, season, today), 'Past crop'));
  };

  const chips = (crops: readonly Crop[]) => (
    <div className="flex flex-wrap gap-3">
      {crops
        .filter((crop) => !known.has(crop.id))
        .map((crop) => (
          <Chip key={crop.id} selected={remembered.has(crop.id)} onClick={() => void toggle(crop)}>
            {crop.name}
          </Chip>
        ))}
    </div>
  );

  return (
    <Dialog open={open} onClose={onClose} title={`What grew in ${bed.name}?`}>
      <div className="flex flex-col gap-5">
        <SegmentedControl
          label="Year"
          value={String(season)}
          options={seasons.map((year) => ({ value: String(year), label: String(year) }))}
          onChange={(year) => setSeason(Number(year))}
        />
        <SearchField label="Find a crop" value={query} onChange={setQuery} />
        {knownCrops.length > 0 && (
          <p>
            Already written down for {season}: {nounList(knownCrops)}.
          </p>
        )}
        {isSearch && found.length === 0 && (
          <p>Nothing matches “{query.trim()}”. Try part of the name.</p>
        )}
        {isSearch
          ? chips(found)
          : groups
              .filter(({ crops }) => crops.some((crop) => !known.has(crop.id)))
              .map(({ group, crops }) => (
                <section key={group} className="flex flex-col gap-2">
                  <h3 className="font-sans text-small font-semibold">
                    {rotationGroups[group].name}
                  </h3>
                  {chips(crops)}
                </section>
              ))}
      </div>
    </Dialog>
  );
}
