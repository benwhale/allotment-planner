import { useState } from 'react';
import { saved } from '@/app/shell';
import { useRows } from '@/db';
import { seasonFor } from '@/domain/grow-list';
import type { Bed } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { SwitchRow } from '@/ui/Fields';
import type { Grown, Series } from '../model/grown';
import { leavingWith, plannedWith, wayOutOf } from '../model/plan';
import { cropLabel, cropLabels, cropsWords, lostWords } from '../model/words';
import { removePlantings, takeOut } from '../writes';
import { usePlantingLinks } from './use-planting-links';

interface PlanProps {
  grown: Grown;
  bed: Bed | null;
  series: Series | null;
}

/** 'all 4 sowings', or 'the 2 sowings to come' when the others have been sown. */
const sowingsWords = (sowings: readonly Grown[], series: Series | null) =>
  sowings.length === series?.all.length
    ? `all ${sowings.length} sowings`
    : `the ${sowings.length} sowings to come`;

/** Everything about a crop that is only planned can still be changed. */
export function ChangePlan(props: PlanProps) {
  const { grown, bed, series } = props;
  const { changePlan, chooseBed } = usePlantingLinks();
  const sowings = plannedWith(grown, series?.all ?? [grown]);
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
  const items = useRows('growItems');
  const [isWhole, setWhole] = useState(true);
  if (!items) return null;
  const sowings = plannedWith(grown, all);
  const { wanted, isOpen } = wayOutOf(sowings, all, items);
  const guests = leavingWith(sowings, all, items);
  const among = [...new Set(guests.flatMap(({ plantings }) => plantings.map((g) => g.crop)))];
  const along = isWhole ? guests : [];
  const isOne = sowings.length === 1;
  const isMix = along.length > 0;
  const name = cropLabels(isMix ? [grown.crop, ...among] : [grown.crop]);
  const what = isMix ? 'them all' : isOne ? 'it' : sowingsWords(sowings, series);
  const take = async () => {
    if (!bed) return;
    const title = `${name} back on your grow list`;
    const season = seasonFor(grown.crop, (sowings[0] ?? grown).row);
    const list = { otherAction: { label: 'Show the list', run: () => showList(season) } };
    if (await saved(title, takeOut(sowings, wanted, title, { along }), list)) leave(bed.id);
  };
  const drop = async () => {
    const isAll = isOne || isMix;
    const title = isAll ? `${name} dropped` : `${name}: ${sowings.length} sowings dropped`;
    const write = removePlantings(sowings, title, wanted, { along });
    if (await saved(title, write)) leave(grown.row.bedId);
  };
  const dropOne = async () => {
    const title = `${cropLabel(grown.crop)}: one sowing dropped`;
    const its = isWhole ? leavingWith([grown], all, items) : [];
    const write = removePlantings([grown], title, undefined, { along: its });
    if (await saved(title, write)) leave(grown.row.bedId);
  };
  const canTakeOut = bed !== null && isOpen;
  const lost = lostWords([...sowings, ...along.flatMap(({ plantings }) => plantings)]);
  return (
    <Card title="If you change your mind">
      <p>
        {canTakeOut
          ? `Take ${isMix ? 'them' : 'it'} out of the bed and ${isMix ? 'they go' : 'it goes'} back on your grow list. Drop ${isMix ? 'them and they come' : 'it and it comes'} off the list too.`
          : `Nothing’s been sown, so dropping ${isMix ? 'them removes them' : 'it removes it'} completely.${wanted && !bed ? ' It goes off your grow list as well.' : ''}`}
        {lost && ` ${lost}`}
      </p>
      {guests.length > 0 && (
        <div className="mt-2">
          <SwitchRow
            label={`With the ${cropsWords(among)}`}
            detail="Planned to grow among it."
            checked={isWhole}
            onChange={setWhole}
          />
        </div>
      )}
      <div className="mt-3 flex flex-col gap-3">
        {canTakeOut && (
          <Button variant="secondary" onClick={() => void take()}>
            Take {what} out of the bed
          </Button>
        )}
        {!isOne && (
          <Button variant="destructive" onClick={() => void dropOne()}>
            Drop only this sowing
          </Button>
        )}
        <Button variant="destructive" onClick={() => void drop()}>
          Drop {what}
        </Button>
      </div>
    </Card>
  );
}
