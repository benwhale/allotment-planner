import type { SheetProps } from '@/app/extensions';
import { useCatalogue } from '@/db';
import { shiftThen } from '@/domain/beds';
import { toldApart } from '@/domain/geometry';
import { treesIn } from '@/domain/influences';
import { cropNoun, treeSeason } from '@/domain/schedule';
import { useForecasts } from '@/services/forecast';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { useDrawnDate, useDrawnLayout, useGrown } from '../data';
import { gapOn, gapWords, isForCrops, neighboursIn } from '../model/gaps';
import { asForecast } from '../model/picking';
import { bedThenWords, cropsThen, readyWords } from './bed-words';

/** A bed on the day that the map shows: its plantings, its trees and the ground that is free. */
function useBedThen(bedId: string) {
  const date = useDrawnDate();
  const layout = useDrawnLayout();
  const grown = useGrown();
  const crops = useCatalogue()?.crop;
  const bed = layout?.beds.find(({ id }) => id === bedId);
  if (!layout || !grown || !crops || !bed) return undefined;
  const here = grown.filter(({ planting }) => planting.bedId === bedId);
  const named = toldApart(layout.trees, layout.plot.northBearingDeg);
  const trees = treesIn(bed, named).map((tree) => ({
    tree,
    crop: tree.cropId ? crops(tree.cropId) : undefined,
  }));
  const gap = isForCrops(bed, layout.trees)
    ? gapOn(bed, neighboursIn(bedId, grown, shiftThen(bed)), date)
    : null;
  return { date, here, trees, gap };
}

/** 'Growing leeks. About half free for 6 weeks, until garlic.' */
export function BedThenPeek({ target }: SheetProps) {
  const then = useBedThen(target.id);
  if (!then) return null;
  const { date, here, trees, gap } = then;
  const nouns = trees.map(({ tree, crop }) => (crop ? cropNoun(crop) : tree.name));
  return <p>{bedThenWords(here, nouns, gap && gapWords(gap, date), date)}</p>;
}

/** What stands there that day, from when to when, and what comes after it. */
export function BedThen({ target }: SheetProps) {
  const then = useBedThen(target.id);
  const forecasts = useForecasts()?.of;
  if (!then || !forecasts) return <Loading />;
  const { date, here, trees } = then;
  const lines = cropsThen(here, date, forecasts);
  if (lines.length + trees.length === 0) {
    return <p>Nothing is growing here, and nothing is planned for the year after.</p>;
  }
  return (
    <List label="Growing then and next">
      {trees.map(({ tree, crop }) => {
        const season = crop && treeSeason(tree, crop, date);
        return (
          <ListRow
            key={tree.id}
            title={tree.name}
            detail={
              season ? readyWords(crop, asForecast(season, forecasts.get(tree.id))) : undefined
            }
          />
        );
      })}
      {lines.map(({ id, name, detail }) => (
        <ListRow key={id} title={name} detail={detail} />
      ))}
    </List>
  );
}
