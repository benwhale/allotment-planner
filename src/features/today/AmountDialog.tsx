import { useState } from 'react';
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
  onClose: (round: Round, isChanged: boolean) => void;
}) {
  const { plot, records, names } = useDay();
  const [round, setRound] = useState(before);
  const { events } = round;
  const [first] = events;
  const litres = events.reduce((sum, event) => sum + event.litres, 0);

  const change = async (choice: WateringChoice) => {
    const known = events.flatMap((event) => {
      const bed = records.beds.find(({ id }) => id === event.bedId);
      return bed ? [{ event, bed }] : [];
    });
    const { result, historyId } = await changeWatering(known, choice, plot.defaults);
    setRound((was) => ({
      ...was,
      events: result,
      steps: historyId === null ? was.steps : [...was.steps, historyId],
    }));
  };
  return (
    <Dialog
      open
      onClose={() => onClose(round, round.steps.length > before.steps.length)}
      title={
        events.length === 1 && first
          ? `How much did ${names.bed(first.bedId) ?? 'it'} get?`
          : 'How much did each bed get?'
      }
    >
      <div className="flex flex-col gap-4">
        <WaterAmount
          value={first}
          defaults={plot.defaults}
          onChange={(choice) => void change(choice)}
        />
        <p role="status">
          That is {aboutLitres(litres)}
          {events.length > 1 && ' in all'}.
        </p>
      </div>
    </Dialog>
  );
}
