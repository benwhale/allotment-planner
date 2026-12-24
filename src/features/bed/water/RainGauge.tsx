import { useState } from 'react';
import { toastUndo } from '@/app/shell';
import { useRowsWhere } from '@/db';
import { addDays, DEFAULT_TIME_ZONE } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import type { Plot, RainReading } from '@/domain/types';
import { buildTimeline, spreadGaugeTotal } from '@/domain/water';
import { saveRainReadings, usePlotTime, useWeather } from '@/services/weather';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { collectingFrom, lastEmptied, readingsOf, totalOf } from './gauge';

/** For whoever has a rain gauge on the plot. It counts for every bed, and beats the weather service. */
export function RainGauge({ plot }: { plot: Plot }) {
  const rows = useRowsWhere('rainReadings', 'plotId', plot.id);
  const { date: today } = usePlotTime();
  const [isOpen, setIsOpen] = useState(false);
  if (!rows) return null;
  const { todays, older } = readingsOf(rows, today, plot.location?.timezone ?? DEFAULT_TIME_ZONE);
  return (
    <>
      <Button variant="secondary" onClick={() => setIsOpen(true)}>
        {todays.length > 0 ? 'Change today’s rain gauge reading' : 'Add a rain gauge reading'}
      </Button>
      {isOpen && (
        <Reading plot={plot} todays={todays} older={older} onClose={() => setIsOpen(false)} />
      )}
    </>
  );
}

function Reading({
  plot,
  todays,
  older,
  onClose,
}: {
  plot: Plot;
  /** What was written down earlier today, for this one to put right. */
  todays: readonly RainReading[];
  older: readonly RainReading[];
  onClose: () => void;
}) {
  const { days: weather } = useWeather();
  const { date: today, hour } = usePlotTime();
  const [earlierMm] = useState(todays.length > 0 ? totalOf(todays) : null);
  const [totalMm, setTotalMm] = useState(earlierMm ?? 0);
  const [emptied, setEmptied] = useState(() => lastEmptied(todays, older, today));

  const save = async () => {
    const timeZone = plot.location?.timezone;
    const timeline = buildTimeline({ weather, today, hour, timeZone });
    const from = collectingFrom(emptied, older);
    const days = spreadGaugeTotal({ totalMm, from, to: today, days: timeline?.days ?? [] });
    const { historyId } = await saveRainReadings(plot.id, days, { instead: todays });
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
        {earlierMm !== null && (
          <p>
            You wrote down {earlierMm} mm today, and can change it here. If you have emptied the
            gauge since, add the two together.
          </p>
        )}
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
