import { useState } from 'react';
import { monthOf } from '@/domain/dates';
import { formatAbout } from '@/domain/reasons';
import { cropNoun, monthAhead, usualMonths } from '@/domain/schedule';
import { startAnswers } from '@/domain/tasks';
import type { Crop, ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { ChipChoice } from '@/ui/ChipChoice';
import { SelectField, TextField } from '@/ui/Fields';
import { MonthField } from '@/ui/MonthField';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { guessStarted, type Place, type Proposal, type Started, startsAs } from '../model/propose';
import { growBy, type Own, sayWhen, type When, whenOf } from '../model/when';

const NAMES: Record<When, string> = {
  kept: 'As it is',
  best: 'Best time',
  month: 'A month',
  day: 'A day',
  started: 'Growing now',
};

interface FieldsProps {
  proposal: Proposal;
  place: Place;
  onChange: (part: Own) => void;
}

/** When it is started, as roughly or as exactly as the user knows. */
export function WhenFields({
  proposal,
  from,
  place,
  known,
  ways,
  isSuggested,
  problem,
  onChange,
}: FieldsProps & {
  /** The crop, with only the ways that it can be started in from the packet that was ticked. */
  from: Crop;
  /** What the form began with. */
  known: Own;
  /** The ways to say it that make sense here. */
  ways: readonly When[];
  /** The dates that it began with are those of a suggestion, and not of a plan. */
  isSuggested: boolean;
  problem: string | undefined;
}) {
  const { crop, variety, wish } = proposal;
  const { frost, today } = place;
  const { start, started, method, isMethodChosen } = wish;
  const when = whenOf(wish);
  // Written down after it was done, so there is nothing to choose, and the day stays as it is.
  const isLog = ways.length === 1;
  return (
    <>
      {!isLog && (
        <SegmentedControl
          label="When"
          value={when}
          options={ways.map((value) => ({
            value,
            label: value === 'kept' && isSuggested ? 'As suggested' : NAMES[value],
          }))}
          onChange={(next) => onChange(sayWhen(next, proposal, place, known))}
        />
      )}
      {when === 'month' && start && (
        <MonthField
          label="Start in"
          value={monthOf(start.from)}
          usual={usualMonths(
            { crop: from, variety, method: isMethodChosen ? method : undefined },
            frost,
            today,
          )}
          onChange={(month) => onChange({ start: monthAhead(month, today) })}
        />
      )}
      {when === 'day' && start && (
        <TextField
          type="date"
          label="Start on"
          error={problem}
          min={today}
          value={start.from}
          onChange={({ target: { value } }) =>
            value && onChange({ start: { from: value, to: value } })
          }
        />
      )}
      {started && new Set(crop.methods.flatMap(startsAs)).size > 1 && (
        <SegmentedControl
          label={isLog ? 'What you did' : 'How far it has got'}
          value={started.as}
          options={[
            { value: 'sown', label: 'Sown' },
            { value: 'planted', label: 'Planted out' },
          ]}
          onChange={(as) =>
            onChange({
              started: isLog ? { ...started, as } : guessStarted({ crop, variety }, place, as),
              method: undefined,
            })
          }
        />
      )}
      {started?.isRough && <RoughDay started={started} today={today} onChange={onChange} />}
      {started && !started.isRough && (
        <TextField
          type="date"
          label={started.as === 'planted' ? 'Planted on' : 'Sown on'}
          hint={`A guess is fine. It sets when the ${cropNoun(crop)} should be ready.`}
          error={problem}
          max={today}
          value={started.date}
          onChange={({ target: { value } }) =>
            value && onChange({ started: { ...started, date: value } })
          }
        />
      )}
      {started && (
        <Button
          variant="quiet"
          className="-ml-4 self-start"
          onClick={() => onChange({ started: turned(started, today) })}
        >
          {started.isRough ? 'I know the day' : 'I only know roughly'}
        </Button>
      )}
    </>
  );
}

/** From a day to the part of the month that it is in, and back. */
function turned({ as, date, isRough }: Started, today: ISODate): Started {
  if (isRough) return { as, date };
  const near = startAnswers(date, today).find((one) => formatAbout(one.date) === formatAbout(date));
  return { as, date: near?.date ?? date, isRough: true };
}

/** 'About mid May', for whoever writes it down long after. */
function RoughDay({
  started,
  today,
  onChange,
}: Pick<FieldsProps, 'onChange'> & { started: Started; today: ISODate }) {
  // The choices stay where they are while one is picked.
  const [around] = useState(started.date);
  return (
    <ChipChoice
      label={`${started.as === 'planted' ? 'Planted' : 'Sown'} about`}
      options={startAnswers(around, today)}
      value={started.date}
      onChange={(date) => onChange({ started: { ...started, date } })}
    />
  );
}

/** How it is started. Until the user picks one, that goes by the time. */
export function MethodField({ proposal, onChange }: Omit<FieldsProps, 'place'>) {
  const { crop, wish } = proposal;
  if (crop.methods.length < 2) return null;
  return (
    <SelectField
      label={wish.started ? 'How it was started' : 'How to start it'}
      value={wish.method.id}
      options={crop.methods.map((m) => ({ value: m.id, label: m.label }))}
      onChange={(id) => {
        const method = crop.methods.find((m) => m.id === id);
        if (method) onChange(growBy(method, wish));
      }}
    />
  );
}
