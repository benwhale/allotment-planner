import { useRef, useState } from 'react';
import type { WateringEvent } from '@/domain/types';
import { aboutLitres, type WateringChoice } from '@/domain/water';
import { changeWatering } from '@/services/water';
import { Dialog } from '@/ui/Dialog';
import { WaterAmount } from '@/ui/WaterAmount';
import { useDay } from './day';

/** One bed that was watered, or several in one go. */
export interface Round {
  /** 'Watered 5 beds' */
  said: string;
  events: readonly WateringEvent[];
  /** The steps in the history that it took, oldest first: to write it down, and to change it. */
  steps: readonly number[];
}

/** Says how much a watering really was. For a round of beds, each one had the same. */
export function AmountDialog({
  round: before,
  onClose,
}: {
  round: Round;
  /** Gets the round as it is once the last change has been saved. */
  onClose: (round: Promise<Round>) => void;
}) {
  const { plot, records, names } = useDay();
  const [{ events }, setRound] = useState(before);
  const [first] = events;
  const litres = events.reduce((sum, event) => sum + event.litres, 0);

  // One after the other: a good soak takes longer to work out than a number of cans.
  const latest = useRef(Promise.resolve(before));
  const change = (choice: WateringChoice) => {
    const known = latest.current;
    const saving = known.then(async (round): Promise<Round> => {
      const poured = round.events.flatMap((event) => {
        const bed = records.beds.find(({ id }) => id === event.bedId);
        return bed ? [{ event, bed }] : [];
      });
      const { result, historyId } = await changeWatering(poured, choice, plot.defaults);
      const steps = historyId === null ? round.steps : [...round.steps, historyId];
      return { ...round, events: result, steps };
    });
    latest.current = saving.catch(() => known);
    void saving.then(setRound);
  };
  return (
    <Dialog
      open
      onClose={() => onClose(latest.current)}
      title={
        events.length === 1 && first
          ? `How much did ${names.bed(first.bedId) ?? 'it'} get?`
          : 'How much did each bed get?'
      }
    >
      <div className="flex flex-col gap-4">
        <WaterAmount value={first} defaults={plot.defaults} onChange={change} />
        <p role="status">
          That is {aboutLitres(litres)}
          {events.length > 1 && ' in all'}.
        </p>
      </div>
    </Dialog>
  );
}
