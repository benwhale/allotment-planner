import { useState } from 'react';
import { toastUndo } from '@/app/shell';
import { useRowsWhere } from '@/db';
import { addDays } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { Plot, RainReading } from '@/domain/types';
import { buildTimeline, spreadGaugeTotal } from '@/domain/water';
import { saveRainReadings, usePlotTime, useWeather } from '@/services/weather';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { collectingFrom, lastEmptied } from './gauge';

/** For whoever has a rain gauge on the plot. It counts for every bed, and beats the weather service. */
export function RainGauge({ plot }: { plot: Plot }) {
  const readings = useRowsWhere('rainReadings', 'plotId', plot.id);
  const [isOpen, setIsOpen] = useState(false);
  if (!readings) return null;
  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        Add a rain gauge reading
      </Button>
      {isOpen && <Reading plot={plot} readings={readings} onClose={() => setIsOpen(false)} />}
    </>
  );
}

function Reading({
  plot,
  readings,
  onClose,
}: {
  plot: Plot;
  readings: readonly RainReading[];
  onClose: () => void;
}) {
  const { days: weather } = useWeather();
  const { date: today, hour } = usePlotTime();
  const [totalMm, setTotalMm] = useState(0);
  const [emptied, setEmptied] = useState(() => lastEmptied(readings, today));

  const save = async () => {
    const timeZone = plot.location?.timezone;
    const timeline = buildTimeline({ weather, today, hour, timeZone });
    const from = collectingFrom(emptied, readings, today);
    const days = spreadGaugeTotal({ totalMm, from, to: today, days: timeline?.days ?? [] });
    const { historyId } = await saveRainReadings(plot.id, days);
    toastUndo(`Rain gauge: ${totalMm} mm`, historyId, { detail: `Since ${formatDay(emptied)}` });
    onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title="Rain gauge"
      actions={
        <Button variant="water" onClick={() => void save()}>
          Save the reading
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <Stepper
          label="Rain in it"
          unit="mm"
          value={totalMm}
          min={0}
          max={300}
          onChange={setTotalMm}
        />
        <TextField
          label="Last emptied"
          type="date"
          value={emptied}
          min={addDays(today, -60)}
          max={today}
          onChange={(e) => {
            const date = e.target.value;
            if (date && date <= today) setEmptied(date);
          }}
          hint="The rain is shared out over the days since then, the way the weather service saw it fall. It counts for every bed."
        />
      </div>
    </Dialog>
  );
}
