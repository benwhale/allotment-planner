import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Screen, saved, toastUndo } from '@/app/shell';
import { repo, usePlot } from '@/db';
import { addDays } from '@/domain/dates';
import {
  type ComparedReading,
  isWorthSaying,
  kindLike,
  type LearnedCold,
  lastSetBack,
  learnedWords,
  READINGS_NEEDED,
} from '@/domain/frost';
import { formatDay } from '@/domain/reasons';
import type { Plot } from '@/domain/types';
import { saveColdReading, useColdReadings, usePlotTime, useWeather } from '@/services/weather';
import { Button, IconButton } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { Stepper, TextField } from '@/ui/Fields';
import { kindLabel } from './kinds';

/** With a space that no line ends on. */
const degrees = (c: number) => `${c}\u00a0°C`.replace('-', '−');
/** The weather service reaches no further back. */
const LONGEST_DAYS = 90;

/** For whoever has a max-min thermometer on the plot: what it said, and what the app makes of it. */
export function ThermometerScreen() {
  const plot = usePlot();
  const known = useColdReadings();
  const { date: today } = usePlotTime();
  return (
    <Screen title="Your thermometer" back="/today">
      {!plot || !known ? (
        <Loading />
      ) : (
        <div className="flex flex-col gap-6">
          <Findings plot={plot} {...known} />
          <NewReading key={today} plot={plot} today={today} readings={known.compared} />
          <Readings readings={known.compared} />
        </div>
      )}
    </Screen>
  );
}

function Findings({
  plot,
  compared,
  learned,
}: {
  plot: Plot;
  compared: readonly ComparedReading[];
  learned: LearnedCold | null;
}) {
  if (!learned) {
    const count = compared.filter(({ use }) => use === 'counts').length;
    return (
      <p>
        Type the lowest reading at each visit. From {READINGS_NEEDED} readings of cold nights on,
        frost warnings go by your own plot instead of the area around it.
        {compared.length > 0 && ` So far ${count} of ${READINGS_NEEDED} count.`}
      </p>
    );
  }
  const { readings, tempC, coldestC, warmestC, isLimited } = learned;
  const kind = kindLike(learned);
  const isOther = isWorthSaying(learned) && kind !== (plot.frost?.microclimate ?? 'average');
  return (
    <div className="flex flex-col gap-2">
      <p className="font-semibold">{learnedWords(learned)}.</p>
      {isLimited ? (
        <p>
          Your last {readings} cold readings say more: they were {rangeWords(coldestC, warmestC)}.
          The app goes no further than {differenceWords(tempC)}, because a thermometer{' '}
          {tempC < 0 ? 'near the ground reads too cold' : 'by a wall or a shed reads too warm'}.
          Check where yours hangs. Frost warnings and tonight’s low allow for{' '}
          {degrees(Math.abs(tempC))}.
        </p>
      ) : (
        <p>
          That is the middle of your last {readings} cold readings, which were{' '}
          {rangeWords(coldestC, warmestC)}. Frost warnings and tonight’s low allow for it.
        </p>
      )}
      {isOther && (
        <p>
          The frost dates that sowing goes by have not changed. Your readings fit the kind of plot
          called “{kindLabel(kind)}”, which you can choose in Settings under Frost dates.
        </p>
      )}
    </div>
  );
}

/** '2 °C colder', '0.5 °C warmer', 'the same' */
function differenceWords(c: number): string {
  if (c === 0) return 'the same';
  return `${degrees(Math.abs(c))} ${c < 0 ? 'colder' : 'warmer'}`;
}

/** 'from 1.4 to 2.4 °C colder', 'from 1 °C colder to 0.5 °C warmer' */
function rangeWords(coldest: number, warmest: number): string {
  if (coldest === warmest) return differenceWords(coldest);
  if (warmest < 0) return `from ${Math.abs(warmest)} to ${differenceWords(coldest)}`;
  if (coldest > 0) return `from ${coldest} to ${differenceWords(warmest)}`;
  return `from ${differenceWords(coldest)} to ${differenceWords(warmest)}`;
}

function NewReading({
  plot,
  today,
  readings,
}: {
  plot: Plot;
  today: string;
  readings: readonly ComparedReading[];
}) {
  const { days } = useWeather();
  const all = readings.map(({ reading }) => reading);
  const on = (date: string) => all.find((reading) => reading.date === date);
  const [date, setDate] = useState(today);
  const [minC, setMinC] = useState(on(today)?.minC ?? 0);
  // Until it is chosen, it follows the day of the reading.
  const [chosen, setChosen] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const earlier = on(date);
  const since = chosen ?? earlier?.since ?? lastSetBack(all, date);
  const isBackwards = since >= date;

  const save = async () => {
    setIsSaving(true);
    const work = saveColdReading(plot.id, { date, since, minC }, days);
    const isSaved = await saved(
      `Thermometer: ${degrees(minC)}`,
      work.then(({ historyId }) => historyId),
      { detail: `Lowest since ${formatDay(since)}` },
    );
    setIsSaving(false);
    if (isSaved) setChosen(null);
  };
  return (
    <Card title={earlier ? 'Change a reading' : 'Add a reading'}>
      <div className="flex flex-col gap-4">
        <Stepper
          label="Lowest it shows"
          unit="°C"
          value={minC}
          min={-30}
          max={30}
          step={0.5}
          onChange={setMinC}
        />
        <TextField
          label="Read on"
          type="date"
          value={date}
          min={addDays(today, -LONGEST_DAYS)}
          max={today}
          onChange={(e) => {
            const next = e.target.value;
            if (!next || next > today) return;
            setDate(next);
            setChosen(null);
            const known = on(next);
            if (known) setMinC(known.minC);
          }}
        />
        <TextField
          label="Last reset before that"
          type="date"
          value={since}
          min={addDays(date, -LONGEST_DAYS)}
          max={addDays(date, -1)}
          error={isBackwards ? 'Choose a day before the reading.' : undefined}
          onChange={(e) => {
            if (e.target.value) setChosen(e.target.value);
          }}
          hint="Reset it after each reading. Hang it in the shade, at chest height and away from walls: near the ground it reads colder, and by a shed warmer."
        />
        <Button disabled={isBackwards || isSaving} onClick={() => void save()}>
          Save the reading
        </Button>
      </div>
    </Card>
  );
}

function Readings({ readings }: { readings: readonly ComparedReading[] }) {
  if (readings.length === 0) return null;
  return (
    <Card title="Your readings">
      <List label="Your readings">
        {readings.map((compared) => {
          const { id, date, since, minC } = compared.reading;
          const remove = async () => {
            const { historyId } = await repo.remove('coldReadings', id);
            toastUndo('Reading removed', historyId);
          };
          return (
            <ListRow
              key={id}
              title={`${degrees(minC)} on ${formatDay(date)}`}
              detail={`Lowest since ${formatDay(since)}. ${comparedWords(compared)}`}
              action={
                <IconButton
                  icon={Trash2}
                  label={`Remove the reading of ${formatDay(date)}`}
                  onClick={() => void remove()}
                />
              }
            />
          );
        })}
      </List>
    </Card>
  );
}

function comparedWords({ areaMinC, differenceC, use }: ComparedReading): string {
  if (areaMinC === null || differenceC === null) {
    return 'It does not count yet, because the weather of those nights is not known.';
  }
  const area = `The forecast had ${degrees(areaMinC)}`;
  if (use === 'too-mild') return `${area}, which is too mild to learn about frost from.`;
  return `${area}, so your plot was ${differenceWords(differenceC)}.`;
}
