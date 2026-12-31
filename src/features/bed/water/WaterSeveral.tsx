import { useMemo, useState } from 'react';
import type { SeveralProps } from '@/app/extensions';
import { saved, useSaving, useToday } from '@/app/shell';
import { usePlot, useRows } from '@/db';
import { nameList, pouredWords } from '@/domain/tasks';
import {
  aboutLitres,
  resolveWatering,
  usualSoak,
  usualSource,
  type WateringChoice,
} from '@/domain/water';
import { logWatering, readPlotWater, usePlotWater } from '@/services/water';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { WaterAmount } from '@/ui/WaterAmount';
import { WaterSource } from '@/ui/WaterSource';
import { DayChoice } from '../DayChoice';
import { latestOn } from './waterings';

/** The same watering for several beds: a good soak today, unless somebody says otherwise. */
export function WaterSeveral({ beds, onDone }: SeveralProps) {
  const today = useToday();
  const plot = usePlot();
  const events = useRows('wateringEvents');
  const water = usePlotWater();
  const [choice, setChoice] = useState<WateringChoice>({ kind: 'soak' });
  const [date, setDate] = useState(today);
  /** Undefined until the user says. */
  const [asked, setAsked] = useState<{ buttId: string | undefined }>();
  const [isSaving, saveOnce, letAgain] = useSaving();
  const defaults = plot?.defaults;
  const sizes = useMemo(
    () => defaults && beds.map((bed) => water.beds.get(bed.id) ?? usualSoak(bed, defaults)),
    [beds, defaults, water.beds],
  );
  if (!defaults || !sizes || !events) return <Loading />;

  const poured = sizes.map((size) => resolveWatering(choice, size, defaults));
  const litres = poured.reduce((sum, one) => sum + one.litres, 0);
  const buttId = asked ? asked.buttId : usualSource(water.lastButt, sizes, defaults);
  // What a soak was on an earlier day is worked out for that day when it is saved.
  const isKnown = date === today || (choice.kind !== 'soak' && choice.kind !== 'light');
  const already = beds.filter(({ id }) =>
    latestOn(
      events.filter(({ bedId }) => bedId === id),
      date,
    ),
  );

  const save = async () => {
    // Known once it has been saved, which is when the message is made.
    const message = { detail: '' };
    const work = async () => {
      const then = await readPlotWater({ on: date });
      const round = beds.map((bed) => then.beds.get(bed.id) ?? usualSoak(bed, defaults));
      const options = { date, defaults, sourceButtId: buttId };
      const { result, historyId } = await logWatering(round, choice, options);
      message.detail = pouredWords(result, defaults, then.butts.get(buttId ?? ''));
      return historyId;
    };
    const isDone = await saved(`Watered ${plural(beds.length, 'bed')}`, work(), message);
    letAgain();
    if (isDone) onDone();
  };
  return (
    <div className="flex flex-col gap-5">
      <p className="text-lead font-semibold">
        {beds.length === 1 ? 'How much did it get?' : 'How much did each bed get?'}
      </p>
      <WaterAmount value={poured[0]} defaults={defaults} onChange={setChoice} />
      <WaterSource butts={water.butts} value={buttId} onChange={(id) => setAsked({ buttId: id })} />
      <DayChoice date={date} today={today} onChange={setDate} />
      {isKnown && (
        <p role="status">
          That is {aboutLitres(litres)}
          {beds.length > 1 && ' in all'}.
        </p>
      )}
      {already.length > 0 && (
        <p>
          Already watered that day: {nameList(already.map(({ name }) => name))}. This is added to
          it.
        </p>
      )}
      <Button variant="water" disabled={isSaving} onClick={() => saveOnce(save)}>
        Log watering for {plural(beds.length, 'bed')}
      </Button>
    </div>
  );
}
