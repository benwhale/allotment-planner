import { useState } from 'react';
import { toastUndo, useToday } from '@/app/shell';
import type { Bed, Plot, WateringEvent } from '@/domain/types';
import { usualSoak, usualSource, wateringWords } from '@/domain/water';
import { removeWatering, usePlotWater } from '@/services/water';
import { Button } from '@/ui/Button';
import { WaterAmount } from '@/ui/WaterAmount';
import { WaterSource } from '@/ui/WaterSource';
import { DayChoice } from '../DayChoice';
import { useWatering } from './use-watering';

/**
 * How much one watering was, where it came from, and when. Every tap is saved at once, so there is
 * nothing to confirm. Without an `event` the first amount writes a watering down, and `onLogged`
 * says which.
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
  const { beds, butts, lastButt } = usePlotWater();
  const [dayToLog, setDayToLog] = useState(today);
  /** Undefined until the user says. */
  const [toLogFrom, setToLogFrom] = useState<{ buttId: string | undefined }>();
  const date = event?.date ?? dayToLog;
  const usual = usualSource(lastButt, [beds.get(bed.id) ?? usualSoak(bed, defaults)], defaults);
  const buttId = event ? event.sourceButtId : toLogFrom ? toLogFrom.buttId : usual;
  const { pour, move, from } = useWatering({ bed, defaults, event, onLogged });

  return (
    <div className="flex flex-col gap-5">
      <p role="status" className="text-lead font-semibold">
        {event
          ? wateringWords(event, defaults, butts.get(event.sourceButtId ?? ''))
          : 'How much did you give it?'}
      </p>
      <WaterAmount
        value={event}
        defaults={defaults}
        onChange={(choice) => void pour(choice, date, buttId)}
      />
      <WaterSource
        butts={butts}
        value={buttId}
        onChange={(id) => {
          setToLogFrom({ buttId: id });
          void from(id);
        }}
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
    const { historyId } = await removeWatering(event);
    toastUndo('Watering removed', historyId);
    onRemoved();
  };
  return (
    <Button variant="quiet" className="-ml-4 self-start" onClick={() => void remove()}>
      Remove this watering
    </Button>
  );
}
