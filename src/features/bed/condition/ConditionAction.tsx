import { TriangleAlert } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useToday } from '@/app/shell';
import { type NewRecord, repo, useRow } from '@/db';
import { amendmentRules, type ConditionAdvice, greenManureOn } from '@/domain/condition';
import type { Amendment, Bed, ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Loading } from '@/ui/EmptyState';
import { AdviceList } from './AdviceList';
import { useLedger } from './data';
import { EntryForm } from './EntryForm';
import {
  type Choice,
  choicesFor,
  coverNames,
  type Kind,
  kindsOf,
  mulchNames,
  phReadings,
} from './kinds';
import { entryTitle } from './words';

type Ledger = NonNullable<ReturnType<typeof useLedger>>;
type Said = Pick<NewRecord<'amendments'>, 'cover' | 'mulch' | 'ph'>;

/** One tap for each thing that was done to a bed today. Several in a row is usual. */
export function ConditionAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const today = useToday();
  const bed = useRow('beds', target.id);
  const ledger = useLedger(target.id);
  /** What is shown in place of the choices: a line of the ledger, or a question before one. */
  const [openId, setOpenId] = useState<string | null>(null);
  const [asking, setAsking] = useState<Choice | null>(null);
  if (!bed || !ledger) return <Loading />;

  const back = () => {
    setOpenId(null);
    setAsking(null);
  };
  const log = async (kind: Kind, said: Said = {}) => {
    back();
    // No message: its button is inked from now on, and pressing it again takes it back.
    await repo.add('amendments', { bedId: bed.id, date: today, kind, ...said }, 'Condition');
  };

  const open = ledger.written.find((entry) => entry.id === openId);
  if (open) {
    return (
      <Page onBack={back}>
        <p role="status" className="text-lead font-semibold">
          {entryTitle(open, today)}
        </p>
        <EntryForm key={open.id} entry={open} onRemoved={back} />
      </Page>
    );
  }
  if (asking) {
    return (
      <Page onBack={back}>
        <Question choice={asking} onAnswer={(said) => void log(asking.kind, said)} />
        <AdviceList
          advice={amendmentRules(asking.kind, bed, ledger.full, today, ledger.next)}
          today={today}
        />
      </Page>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <Choices
        bed={bed}
        ledger={ledger}
        today={today}
        onPick={(choice) => (choice.asks ? setAsking(choice) : void log(choice.kind))}
        onOpen={setOpenId}
      />
      <Button onClick={onDone}>Done</Button>
    </div>
  );
}

function Page({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-5">
      {children}
      <Button variant="secondary" onClick={onBack}>
        Back to the list
      </Button>
    </div>
  );
}

/** What was logged today is inked, and opens for the details. */
function Choices({
  bed,
  ledger: { written, full, next },
  today,
  onPick,
  onOpen,
}: {
  bed: Bed;
  ledger: Ledger;
  today: ISODate;
  onPick: (choice: Choice) => void;
  onOpen: (entryId: string) => void;
}) {
  const now = written.filter((entry) => entry.date === today);
  const loggedAs = (choice: Choice): Amendment | undefined =>
    now.findLast((entry) => kindsOf(choice).includes(entry.kind));
  const choices = choicesFor({
    cover: bed.cover,
    mulch: bed.mulch,
    hasGreenManure: greenManureOn(full, today)?.state === 'growing',
    loggedToday: new Set(now.map((entry) => entry.kind)),
  });
  /** What speaks against doing any of it today. */
  const warnings = choices.map((choice) =>
    amendmentRules(choice.kind, bed, full, today, next).filter((advice) => advice.level !== 'tip'),
  );
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be a wrapping flex row */}
      <div role="group" aria-label="What did you do?" className="flex flex-wrap gap-3">
        {choices.map((choice, i) => {
          const entry = loggedAs(choice);
          return (
            <Chip
              key={choice.kind}
              selected={entry !== undefined}
              {...(warnings[i]?.length ? { icon: TriangleAlert } : {})}
              onClick={() => (entry ? onOpen(entry.id) : onPick(choice))}
            >
              {choice.label}
            </Chip>
          );
        })}
      </div>
      {now.length > 0 && (
        <p role="status">
          Logged for today. Tap one again to say more, change the day or remove it.
        </p>
      )}
      <AdviceList advice={oncePerRule(warnings.flat())} today={today} />
    </>
  );
}

/** Lime after manure and manure after lime are one thing to know. */
const oncePerRule = (advice: readonly ConditionAdvice[]) =>
  advice.filter((a, i) => advice.findIndex((b) => b.rule === a.rule) === i);

/** Asks for what a line in the ledger means nothing without. An answer logs it. */
function Question({ choice, onAnswer }: { choice: Choice; onAnswer: (said: Said) => void }) {
  const answers: { label: string; said: Said }[] =
    choice.asks === 'ph'
      ? phReadings.map((ph) => ({ label: ph.toFixed(1), said: { ph } }))
      : choice.asks === 'cover'
        ? Object.entries(coverNames).map(([cover, label]) => ({
            label,
            said: { cover: cover as keyof typeof coverNames },
          }))
        : Object.entries(mulchNames).map(([mulch, label]) => ({
            label,
            said: { mulch: mulch as keyof typeof mulchNames },
          }));
  const question = choice.asks === 'ph' ? 'What did the test show?' : `${choice.label} with what?`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lead font-semibold">{question}</p>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset cannot be a wrapping flex row */}
      <div role="group" aria-label={question} className="flex flex-wrap gap-3">
        {answers.map(({ label, said }) => (
          <Chip key={label} onClick={() => onAnswer(said)}>
            {label}
          </Chip>
        ))}
      </div>
    </div>
  );
}
