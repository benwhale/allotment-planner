import { useState } from 'react';
import type { SeveralProps } from '@/app/extensions';
import { saved, useSaving, useToday } from '@/app/shell';
import { amendmentRules, greenManureOn } from '@/domain/condition';
import { amendmentName } from '@/domain/reasons';
import { nameList } from '@/domain/tasks';
import type { Bed, ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { ChipChoice } from '@/ui/ChipChoice';
import { Loading } from '@/ui/EmptyState';
import { TextField } from '@/ui/Fields';
import { plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { DayChoice } from '../DayChoice';
import { AdviceList } from './AdviceList';
import { useLedgers } from './data';
import {
  type Choice,
  choicesFor,
  coverNames,
  type Entry,
  hasAmount,
  hasMaterial,
  kindsOf,
  mulchNames,
  phReadings,
  usuals,
} from './kinds';
import { logForBeds } from './log-several';
import { adviceByBeds } from './several';

type Said = Omit<Entry, 'kind'> & { kind?: Entry['kind']; amount?: string };

const NOTHING_LOGGED: ReadonlySet<Entry['kind']> = new Set();

/** The same thing done to several beds, with all there is to say about it, as one step to undo. */
export function ConditionSeveral({ beds, onDone }: SeveralProps) {
  const today = useToday();
  const ledgers = useLedgers(beds);
  const [choice, setChoice] = useState<Choice>();
  /** What was answered so far. It is for this choice, so another one starts again. */
  const [said, setSaid] = useState<Said>({});
  const [date, setDate] = useState<ISODate>(today);
  const [isSaving, saveOnce, letAgain] = useSaving();
  if (!ledgers) return <Loading />;

  const choicesOf = (bed: Bed) =>
    choicesFor({
      cover: bed.cover,
      mulch: bed.mulch,
      hasGreenManure: greenManureOn(ledgers.get(bed.id)?.full ?? [], today)?.state === 'growing',
      loggedToday: NOTHING_LOGGED,
    });
  const canHave = (bed: Bed, { kind }: Choice) => choicesOf(bed).some((one) => one.kind === kind);
  // In the order that they have for one bed.
  const all = choicesFor({
    cover: beds.find(({ cover }) => cover !== 'open')?.cover ?? 'open',
    mulch: beds.find(({ mulch }) => mulch !== 'none')?.mulch ?? 'none',
    hasGreenManure: true,
    loggedToday: NOTHING_LOGGED,
  }).filter((one) => beds.some((bed) => canHave(bed, one)));

  const theirs = choice ? beds.filter((bed) => canHave(bed, choice)) : [];
  const others = beds.filter((bed) => !theirs.includes(bed));
  const already = theirs.filter((bed) =>
    ledgers
      .get(bed.id)
      ?.written.some((line) => line.date === date && choice && kindsOf(choice).includes(line.kind)),
  );
  const isAnswered = choice && (!choice.asks || said[choice.asks] !== undefined);
  const usual = choice && usuals[choice.kind];
  const say = (part: Said) => setSaid((before) => ({ ...before, ...part }));

  const advice = choice
    ? adviceByBeds(
        theirs.map((bed) => {
          const { full, next } = ledgers.get(bed.id) ?? { full: [], next: [] };
          return { bed, advice: amendmentRules(choice.kind, bed, full, date, next) };
        }),
      )
    : [];

  const save = async () => {
    if (!choice) return;
    const entry = {
      ...said,
      kind: said.kind ?? choice.kind,
      material: said.material?.trim() || undefined,
      amount: said.amount?.trim() || undefined,
      date,
    };
    const title = `${amendmentName(entry.kind)}: ${plural(theirs.length, 'bed')}`;
    const isDone = await saved(
      title,
      logForBeds(
        title,
        theirs.map(({ id }) => id),
        entry,
      ),
    );
    letAgain();
    if (isDone) onDone();
  };

  return (
    <div className="flex flex-col gap-5">
      <ChipChoice
        label="What did you do?"
        options={all.map(({ kind, label }) => ({ id: kind, label }))}
        value={choice?.kind}
        onChange={(kind) => {
          setChoice(all.find((one) => one.kind === kind));
          setSaid({});
        }}
      />
      {choice?.asks === 'cover' && (
        <ChipChoice
          label={`${choice.label} with what?`}
          options={optionsOf(coverNames)}
          value={said.cover as keyof typeof coverNames | undefined}
          onChange={(cover) => say({ cover })}
        />
      )}
      {choice?.asks === 'mulch' && (
        <ChipChoice
          label={`${choice.label} with what?`}
          options={optionsOf(mulchNames)}
          value={said.mulch as keyof typeof mulchNames | undefined}
          onChange={(mulch) => say({ mulch })}
        />
      )}
      {choice?.asks === 'ph' && (
        <ChipChoice
          label="What did the test show?"
          options={phReadings.map((ph) => ({ id: `${ph}`, label: ph.toFixed(1) }))}
          value={said.ph === undefined ? undefined : `${said.ph}`}
          onChange={(ph) => say({ ph: Number(ph) })}
        />
      )}
      {choice?.kind === 'manure' && (
        <SegmentedControl<'rotted' | 'fresh' | ''>
          label="How rotted was it?"
          showLabel
          value={said.fresh === undefined ? '' : said.fresh ? 'fresh' : 'rotted'}
          options={[
            { value: 'rotted', label: 'Well rotted' },
            { value: 'fresh', label: 'Fresh' },
          ]}
          onChange={(next) => say({ fresh: next === 'fresh' })}
        />
      )}
      {choice && usual && (
        <ChipChoice
          label="What was it?"
          options={usual.map(({ label }) => ({ id: label, label }))}
          value={
            usual.find(
              ({ entry }) =>
                entry.kind === (said.kind ?? (said.material ? choice.kind : undefined)) &&
                entry.material === said.material,
            )?.label
          }
          onChange={(label) => {
            const chosen = usual.find((one) => one.label === label);
            if (chosen) say({ material: undefined, ...chosen.entry });
          }}
        />
      )}
      {choice && hasMaterial(choice.kind) && (
        <TextField
          label={usual ? 'Or in your own words' : 'What was it?'}
          value={said.material ?? ''}
          onChange={(e) => say({ kind: choice.kind, material: e.target.value })}
        />
      )}
      {choice && hasAmount(choice.kind) && (
        <TextField
          label={beds.length === 1 ? 'How much?' : 'How much on each bed?'}
          placeholder="Such as 3 barrows"
          value={said.amount ?? ''}
          onChange={(e) => say({ amount: e.target.value })}
        />
      )}
      {choice && <DayChoice date={date} today={today} onChange={setDate} />}
      {advice.map(({ key, beds: some, advice: one }) => (
        <div key={key} className="flex flex-col gap-2">
          {beds.length > some.length && (
            <p className="font-semibold">{nameList(some.map(({ name }) => name))}</p>
          )}
          <AdviceList advice={[one]} today={today} />
        </div>
      ))}
      {already.length > 0 && (
        <p>
          Already logged for that day: {nameList(already.map(({ name }) => name))}. This is added to
          it.
        </p>
      )}
      {choice && others.length > 0 && (
        <p>
          Left out, because there is nothing there for it:{' '}
          {nameList(others.map(({ name }) => name))}.
        </p>
      )}
      <Button disabled={isSaving || !isAnswered} onClick={() => saveOnce(save)}>
        {choice ? `Log it for ${plural(theirs.length, 'bed')}` : 'Log it'}
      </Button>
    </div>
  );
}

const optionsOf = <K extends string>(names: Record<K, string>) =>
  (Object.entries(names) as [K, string][]).map(([id, label]) => ({ id, label }));
