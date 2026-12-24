import { saved } from '@/app/shell';
import { useRow } from '@/db';
import { seasonFor } from '@/domain/grow-list';
import type { Bed } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import type { Grown, Series } from '../model/grown';
import { cropLabel } from '../model/words';
import { removePlantings, takeOut } from '../writes';
import { usePlantingLinks } from './use-planting-links';

interface PlanProps {
  grown: Grown;
  bed: Bed | null;
  series: Series | null;
}

/** Its repeat sowings, itself included, that nobody has started on. They are planned together. */
const planned = ({ grown, series }: Pick<PlanProps, 'grown' | 'series'>): readonly Grown[] =>
  series?.all.filter(({ status }) => status === 'planned') ?? [grown];

/** 'all 4 sowings', or 'the 2 sowings to come' when the others have been sown. */
const sowingsWords = (sowings: readonly Grown[], series: Series | null) =>
  sowings.length === series?.all.length
    ? `all ${sowings.length} sowings`
    : `the ${sowings.length} sowings to come`;

/** Everything about a crop that is only planned can still be changed. */
export function ChangePlan(props: PlanProps) {
  const { grown, bed, series } = props;
  const { changePlan, chooseBed } = usePlantingLinks();
  const sowings = planned(props);
  if (!bed) return <Button onClick={() => chooseBed(grown)}>Choose a bed</Button>;
  return (
    <div className="flex flex-col gap-3">
      <Button variant="secondary" onClick={() => changePlan(grown)}>
        Change the plan
      </Button>
      <Button variant="secondary" onClick={() => chooseBed(grown)}>
        Move {sowings.length > 1 && `${sowingsWords(sowings, series)} `}to another bed
      </Button>
    </div>
  );
}

/** Out of its bed again, or off the plan altogether. Neither leaves a trace on the bed. */
export function GiveUpPlan(props: PlanProps & { all: readonly Grown[] }) {
  const { grown, bed, series, all } = props;
  const { leave, showList } = usePlantingLinks();
  const item = useRow('growItems', grown.row.growItemId);
  const sowings = planned(props);
  if (item === undefined) return null;
  const name = cropLabel(grown.crop);
  // What the list has them for is not settled while another planting is for it too.
  const isShared = all.some((g) => item && g.row.growItemId === item.id && !sowings.includes(g));
  const wanted = item && !isShared ? item : undefined;
  const hasBegun = series !== null && sowings.length < series.all.length;
  const isOne = sowings.length === 1;
  const take = async () => {
    if (!bed) return;
    const title = `${name} back on your grow list`;
    const season = seasonFor(grown.crop, (sowings[0] ?? grown).row);
    const list = { otherAction: { label: 'Show the list', run: () => showList(season) } };
    if (await saved(title, takeOut(sowings, wanted, bed, title), list)) leave(bed.id);
  };
  const drop = async () => {
    const title = isOne ? `${name} dropped` : `${name}: ${sowings.length} sowings dropped`;
    if (await saved(title, removePlantings(sowings, title, wanted))) leave(grown.row.bedId);
  };
  const dropOne = async () => {
    const title = `${name}: one sowing dropped`;
    if (await saved(title, removePlantings([grown], title))) leave(grown.row.bedId);
  };
  const canTakeOut = bed !== null && !hasBegun && !isShared;
  const notes = sowings.filter(({ row }) => row.notes).length;
  return (
    <Card title="If you change your mind">
      <p>
        {canTakeOut
          ? 'Out of its bed, it goes back on your grow list until you know where. Dropping it takes it off the list as well.'
          : 'Nothing has been sown, so dropping it leaves no trace.'}
        {notes > 0 && ` ${notes > 1 ? 'Its notes are' : 'Its note is'} not kept.`}
      </p>
      <div className="mt-3 flex flex-col gap-3">
        {canTakeOut && (
          <Button variant="secondary" onClick={() => void take()}>
            Take {isOne ? 'it' : sowingsWords(sowings, series)} out of the bed
          </Button>
        )}
        {!isOne && (
          <Button variant="destructive" onClick={() => void dropOne()}>
            Drop only this sowing
          </Button>
        )}
        <Button variant="destructive" onClick={() => void drop()}>
          Drop {isOne ? 'it' : sowingsWords(sowings, series)}
        </Button>
      </div>
    </Card>
  );
}
