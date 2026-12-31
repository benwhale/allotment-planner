import { useMemo, useState } from 'react';
import { searchCrops } from '@/data/crops';
import { repo, useCatalogue, useRows } from '@/db';
import { nounList, type RotationContext, rotationGroups } from '@/domain/rotation';
import type { Bed, Crop } from '@/domain/types';
import { Chip } from '@/ui/Chip';
import { SearchField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { cropsByGroup, isRemembered, rememberedCrop } from './remembered';

/**
 * What grew in a bed in one past season: a tap for each crop, another to take it back. Give it a key
 * of the bed and the season, because what it starts with is settled when it opens.
 */
export function PastCrops({
  bed,
  season,
  ctx,
}: {
  bed: Bed;
  season: number;
  ctx: RotationContext;
}) {
  const plantings = useRows('plantings');
  const wishes = useRows('growItems');
  return (
    plantings &&
    wishes && (
      <Choice
        bed={bed}
        season={season}
        ctx={ctx}
        grown={new Set([...plantings, ...wishes].map(({ cropId }) => cropId))}
      />
    )
  );
}

function Choice({
  bed,
  season,
  ctx,
  grown,
}: {
  bed: Bed;
  season: number;
  ctx: RotationContext;
  grown: ReadonlySet<string>;
}) {
  const catalogue = useCatalogue();
  const [query, setQuery] = useState('');
  // As it was at the start, so that no crop moves up the page when it is tapped.
  const [own] = useState(grown);
  const groups = useMemo(() => cropsByGroup(catalogue?.crops ?? []), [catalogue]);
  const all = groups.flatMap((g) => g.crops);
  const isSearch = query.trim() !== '';
  const found = isSearch ? searchCrops(all, query).map((match) => match.crop) : [];

  const grew = ctx.plantings.filter((p) => p.seasonYear === season);
  const remembered = new Map(grew.filter(isRemembered).map((p) => [p.cropId, p.id]));
  const known = new Set(grew.filter((p) => !isRemembered(p)).map((p) => p.cropId));
  const knownCrops = [...known].flatMap((id) => ctx.crops(id) ?? []);
  const isOffered = (crop: Crop) => !known.has(crop.id);
  const yours = all
    .filter((crop) => own.has(crop.id) && isOffered(crop))
    .sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));
  const others = groups
    .map(({ group, crops }) => ({
      group,
      crops: crops.filter((crop) => !own.has(crop.id) && isOffered(crop)),
    }))
    .filter(({ crops }) => crops.length > 0);

  const toggle = async (crop: Crop) => {
    const plantingId = remembered.get(crop.id);
    await (plantingId
      ? repo.remove('plantings', plantingId, 'Past crop')
      : repo.add('plantings', rememberedCrop(bed, crop, season), 'Past crop'));
  };

  const chips = (crops: readonly Crop[]) => (
    <div className="flex flex-wrap gap-3">
      {crops.map((crop) => (
        <Chip key={crop.id} selected={remembered.has(crop.id)} onClick={() => void toggle(crop)}>
          {crop.name}
        </Chip>
      ))}
    </div>
  );
  const part = (title: string, crops: readonly Crop[]) => (
    <section key={title} className="flex flex-col gap-2">
      <h3 className="font-sans text-small font-semibold">{title}</h3>
      {chips(crops)}
    </section>
  );

  return (
    <>
      <SearchField label="Find a crop" value={query} onChange={setQuery} />
      {knownCrops.length > 0 && (
        <p>
          Already written down for {season}: {nounList(knownCrops)}.
        </p>
      )}
      {isSearch && found.length === 0 && (
        <p>Nothing matches “{query.trim()}”. Try part of the name.</p>
      )}
      {isSearch ? (
        chips(found.filter(isOffered))
      ) : (
        <>
          {yours.length > 0 && part('Crops you grow', yours)}
          <More label="Show all other crops" isOpen={yours.length === 0}>
            {others.map(({ group, crops }) => part(rotationGroups[group].name, crops))}
          </More>
        </>
      )}
    </>
  );
}
