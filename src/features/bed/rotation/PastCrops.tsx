import { useMemo, useState } from 'react';
import { searchCrops } from '@/data/crops';
import { repo, useCatalogue, useRows } from '@/db';
import {
  type HistoryCrop,
  type RotationContext,
  rotationGroups,
  seasonEnd,
} from '@/domain/rotation';
import type { Bed, Crop } from '@/domain/types';
import { Chip } from '@/ui/Chip';
import { cn } from '@/ui/cn';
import { SearchField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { cropWords } from './crop-words';
import { cropsByGroup, rememberedCrop, toldApart } from './remembered';

/**
 * What grew in a bed in one past season: a tap for each crop, another to take it back. Give it a key
 * of the bed and the season, because what it starts with is settled when it opens.
 */
export function PastCrops({
  bed,
  season,
  grew,
  ctx,
}: {
  bed: Bed;
  season: number;
  /** What the bed's history has for the season, which need not be the year of the harvest. */
  grew: readonly HistoryCrop[];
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
        grew={grew}
        ctx={ctx}
        grown={new Set([...plantings, ...wishes].map(({ cropId }) => cropId))}
      />
    )
  );
}

function Choice({
  bed,
  season,
  grew,
  ctx,
  grown,
}: {
  bed: Bed;
  season: number;
  grew: readonly HistoryCrop[];
  ctx: RotationContext;
  grown: ReadonlySet<string>;
}) {
  const catalogue = useCatalogue();
  const [query, setQuery] = useState('');
  // As it was at the start, so that no crop moves up the page when it is tapped. One that was found
  // by searching joins them, to be in sight afterwards.
  const [own, setOwn] = useState(grown);
  const groups = useMemo(() => cropsByGroup(catalogue?.crops ?? []), [catalogue]);
  const all = groups.flatMap((g) => g.crops);
  const isSearch = query.trim() !== '';
  const found = isSearch ? searchCrops(all, query).map((match) => match.crop) : [];

  const { remembered, others: known } = toldApart(grew, ctx.plantings, season);
  const knownIds = new Set(known.map(({ cropId }) => cropId));
  const isOffered = (crop: Crop) => remembered.has(crop.id) || !knownIds.has(crop.id);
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
    if (isSearch) setOwn(new Set([...own, crop.id]));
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
      {bed.earlier?.some(({ until }) => until > seasonEnd(season)) && (
        <p>
          {bed.name} has been moved or resized since {season}. Say what grew in the bed itself,
          wherever it was then.
        </p>
      )}
      <SearchField label="Find a crop" value={query} onChange={setQuery} />
      {known.length > 0 && (
        <p>
          Already written down for {season}: {cropWords(known, ctx)}.
        </p>
      )}
      {isSearch && found.length === 0 && (
        <p>Nothing matches “{query.trim()}”. Try part of the name.</p>
      )}
      {isSearch && chips(found.filter(isOffered))}
      {/* Still there during a search, so that what was unfolded is so afterwards. */}
      <div className={cn(isSearch ? 'hidden' : 'contents')}>
        {yours.length > 0 && part('Crops you grow', yours)}
        <More label="Show all other crops" isOpen={yours.length === 0}>
          {others.map(({ group, crops }) => part(rotationGroups[group].name, crops))}
        </More>
      </div>
    </>
  );
}
