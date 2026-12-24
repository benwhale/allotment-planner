import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { usePlot, useRow, useRowsWhere } from '@/db';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { WateringForm } from './WateringForm';
import { latestOn } from './waterings';

/** Changes the last watering of today, or adds one. */
export function WaterAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const today = useToday();
  const plot = usePlot();
  const bed = useRow('beds', target.id);
  const events = useRowsWhere('wateringEvents', 'bedId', target.id);
  /** Undefined until the records have been read, and null for a new one. */
  const [id, setId] = useState<string | null>();
  if (id === undefined && events) setId(latestOn(events, today)?.id ?? null);
  /** Each new watering starts from a clean form. */
  const [round, setRound] = useState(0);
  if (!plot || !bed || !events) return <Loading />;

  const event = events.find((e) => e.id === id);
  return (
    <div className="flex flex-col gap-5">
      <WateringForm
        key={round}
        bed={bed}
        plot={plot}
        event={event}
        onLogged={(e) => setId(e.id)}
        onRemoved={onDone}
      />
      <div className="flex flex-col gap-3">
        <Button variant="water" onClick={onDone}>
          Done
        </Button>
        {event && (
          <Button
            variant="secondary"
            onClick={() => {
              setId(null);
              setRound(round + 1);
            }}
          >
            Add another watering
          </Button>
        )}
      </div>
    </div>
  );
}
