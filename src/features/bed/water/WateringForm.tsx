import { useState } from 'react';
import { toastUndo, useToday } from '@/app/shell';
import { repo } from '@/db';
import type { Bed, Plot, WateringEvent } from '@/domain/types';
import { wateringWords } from '@/domain/water';
import { Button } from '@/ui/Button';
import { WaterAmount } from '@/ui/WaterAmount';
import { DayChoice } from '../DayChoice';
import { useWatering } from './use-watering';

/**
 * How much one watering was, and when. Every tap is saved at once, so there is nothing to confirm.
 * Without an `event` the first amount writes a watering down, and `onLogged` says which.
 */
export function WateringForm({
  bed,
  plot: { defaults },
  event,
  onLogged,
  onRemoved,
}: {
  bed: Bed;
  plot: Plot;
  event: WateringEvent | undefined;
  onLogged: (event: WateringEvent) => void;
  onRemoved: () => void;
}) {
  const today = useToday();
  const [dayToLog, setDayToLog] = useState(today);
  const date = event?.date ?? dayToLog;
  const { pour, move } = useWatering({ bed, defaults, event, onLogged });

  return (
    <div className="flex flex-col gap-5">
      <p role="status" className="text-lead font-semibold">
        {event ? wateringWords(event, defaults) : 'How much did you give it?'}
      </p>
      <WaterAmount
        value={event}
        defaults={defaults}
        onChange={(choice) => void pour(choice, date)}
      />
      <DayChoice
        date={date}
        today={today}
        onChange={(to) => {
          setDayToLog(to);
          void move(to);
        }}
      />
      {event && <Remove event={event} onRemoved={onRemoved} />}
    </div>
  );
}

function Remove({ event, onRemoved }: { event: WateringEvent; onRemoved: () => void }) {
  const remove = async () => {
    const { historyId } = await repo.remove('wateringEvents', event.id, 'Watering');
    toastUndo('Watering removed', historyId);
    onRemoved();
  };
  return (
    <Button variant="quiet" className="-ml-4 self-start" onClick={() => void remove()}>
      Remove this watering
    </Button>
  );
}
