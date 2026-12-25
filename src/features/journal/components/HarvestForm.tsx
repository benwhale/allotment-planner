import { useState } from 'react';
import { saved, useSaving } from '@/app/shell';
import { capital, formatDay } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { countedAs, lastPickWords, usualAmount } from '@/domain/tasks';
import type { Crop, Harvest, ISODate } from '@/domain/types';
import { logHarvest, type Picking } from '@/services/harvest';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { SelectField } from '@/ui/Fields';
import { HarvestAmount, isNoAmount } from '@/ui/HarvestAmount';
import { HarvestFields, type Picked } from '@/ui/HarvestFields';
import { clearedLately, usePlaced, writable } from '../data';
import type { JournalRecords, Place } from '../model/entries';
import { changeHarvest } from '../writes';
import { DayField } from './parts';

interface Source {
  id: string;
  label: string;
  crop: Crop;
  from: Picking['from'];
  /** Its ground was cleared on this day, so nothing was picked after it. */
  clearedOn?: ISODate | null;
}

/** Logs a harvest from anything that grows on the plot, or in one bed or on one tree. */
export function HarvestForm(props: {
  journal: JournalRecords;
  today: ISODate;
  place?: Place;
  onDone: () => void;
}) {
  const { journal, place } = props;
  const plot = usePlaced();
  const [asked, setAsked] = useState<string>();
  if (!plot) return <Loading />;
  const isHere = (bedId: string | null) => !place || ('bedId' in place && place.bedId === bedId);
  const sources: Source[] = [
    ...writable(plot.placed.filter((one) => isHere(one.planting.bedId))).map((one) => {
      const {
        planting,
        ctx: { crop },
      } = one;
      const clearedOn = clearedLately(one);
      const bed = journal.beds.find(({ id }) => id === planting.bedId);
      const noun = capital(cropNoun(crop));
      return {
        id: planting.id,
        label: [noun, !place && bed?.name, clearedOn && 'cleared'].filter(Boolean).join(', '),
        clearedOn,
        crop,
        from: { plantingId: planting.id, bedId: planting.bedId ?? undefined },
      };
    }),
    ...journal.trees
      .filter(({ id }) => !place || ('treeId' in place && place.treeId === id))
      .flatMap(({ id, name, cropId }) => {
        const crop = journal.library.crop(cropId ?? '');
        return crop ? [{ id, label: name, crop, from: { treeId: id } }] : [];
      }),
  ];
  const source = sources.find(({ id }) => id === asked) ?? sources[0];
  if (!source) return <p>Nothing is growing here that could be picked.</p>;
  return (
    <div className="flex flex-col gap-5">
      {sources.length > 1 ? (
        <SelectField
          label="What did you pick?"
          value={source.id}
          options={sources.map(({ id, label }) => ({ value: id, label }))}
          onChange={setAsked}
        />
      ) : (
        <p className="text-lead font-semibold">{source.label}</p>
      )}
      <Amounts key={source.id} {...props} source={source} />
    </div>
  );
}

function Amounts({
  source: { id, crop, from, clearedOn },
  journal: { harvests },
  today,
  onDone,
}: {
  source: Source;
  journal: JournalRecords;
  today: ISODate;
  onDone: () => void;
}) {
  const [picked, setPicked] = useState<Picked>(() => ({
    quantity: usualAmount(
      crop,
      harvests.filter((h) => h.plantingId === id || h.treeId === id),
    ),
    isLast: false,
    on: clearedOn ?? today,
  }));
  const { quantity, isLast, on: date } = picked;
  const [isSaving, saveOnce, letAgain] = useSaving();
  const save = async () => {
    const work = logHarvest({ from, crop, date, quantity, isLast });
    const isDone = await saved(
      `Harvest logged: ${cropNoun(crop)}`,
      work.then(({ historyId }) => historyId),
    );
    letAgain();
    if (isDone) onDone();
  };
  return (
    <>
      {clearedOn && <p>Cleared on {formatDay(clearedOn)}, so it counts for that day.</p>}
      <HarvestFields
        value={picked}
        today={today}
        counted={countedAs(crop)}
        lastWords={lastPickWords(crop, 'treeId' in from)}
        onChange={setPicked}
      />
      <Button
        disabled={isSaving || isNoAmount(quantity) || date > today}
        onClick={() => saveOnce(save)}
      >
        Log harvest
      </Button>
    </>
  );
}

/** Puts a harvest right that was logged wrong. */
export function HarvestChange({
  harvest,
  crop,
  today,
  onDone,
}: {
  harvest: Harvest;
  crop: Crop | undefined;
  today: ISODate;
  onDone: () => void;
}) {
  const [quantity, setQuantity] = useState(harvest.quantity);
  const [date, setDate] = useState(harvest.date);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const save = async () => {
    const said = 'Harvest changed';
    const isDone = await saved(said, changeHarvest(said, harvest, { date, quantity }, crop));
    letAgain();
    if (isDone) onDone();
  };
  return (
    <div className="flex flex-col gap-5">
      <HarvestAmount value={quantity} counted={crop && countedAs(crop)} onChange={setQuantity} />
      <DayField label="Picked on" value={date} today={today} onChange={setDate} />
      <Button
        disabled={isSaving || isNoAmount(quantity) || date > today}
        onClick={() => saveOnce(save)}
      >
        Save changes
      </Button>
    </div>
  );
}
