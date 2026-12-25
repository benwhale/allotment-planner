import { CalendarClock } from 'lucide-react';
import { useState } from 'react';
import { saved, useSaving, useToday } from '@/app/shell';
import { useRow, useRows } from '@/db';
import { givenUpWith } from '@/domain/forecast';
import { describeReasons, type ReasonNames } from '@/domain/reasons';
import { formatDay, formatSpell, listOf } from '@/domain/reasons/format';
import { cropNoun } from '@/domain/schedule';
import type { ISODate, PlanAdjustment, Reason } from '@/domain/types';
import { useAcceptance, useForecasts, usePlanAdjustments } from '@/services/forecast';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { Notice } from '@/ui/Notice';
import { useReasonNames } from './data';
import { accept, dismiss } from './writes';

/** One proposal: what is the matter, what could be done, and what comes of it. */
export function AdjustmentCard({ adjustment }: { adjustment: PlanAdjustment }) {
  const names = useReasonNames();
  const today = useToday();
  const bed = useRow('beds', adjustment.bedId);
  const states = useRows('taskStates');
  const others = usePlanAdjustments()?.filter((a) => a.alternativeTo === adjustment.key) ?? [];
  const work = useAcceptance();
  const plantings = useForecasts()?.plantings ?? [];
  const [isChoosing, setChoosing] = useState(false);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const { key, title, reasons } = adjustment;
  const [why, because] = parted(reasons);

  // What else comes of it, apart from its reasons.
  const alsoWords = (chosen: PlanAdjustment) => {
    const guests = givenUpWith(chosen, plantings).map(cropNoun);
    const gone =
      guests.length > 0 && `The ${listOf(guests, 'and')} planned with it are given up too.`;
    return [gone, jobWords(chosen, today)].filter(Boolean).join(' ');
  };

  const onAccept = (chosen: PlanAdjustment) =>
    saveOnce(async () => {
      if (!work || !states) return letAgain();
      const decided = { key, today, states };
      const isSaved = await saved(chosen.title, accept(chosen.title, work(chosen), decided));
      setChoosing(false);
      if (!isSaved) letAgain();
    });
  const onDismiss = () =>
    saveOnce(async () => {
      if (!states) return letAgain();
      const said = 'Plan left as it is';
      if (!(await saved(said, dismiss(said, key, states)))) letAgain();
    });

  return (
    <Notice
      icon={CalendarClock}
      title={title}
      action={
        <div className="mt-1 flex flex-wrap gap-3">
          <Button disabled={isSaving || !work} onClick={() => onAccept(adjustment)}>
            Do that
          </Button>
          {others.length > 0 && (
            <Button variant="secondary" disabled={isSaving} onClick={() => setChoosing(true)}>
              Other ways
            </Button>
          )}
          <Button variant="quiet" className="-ml-4" disabled={isSaving} onClick={onDismiss}>
            Leave the plan
          </Button>
        </div>
      }
    >
      <p>
        {bed && `${bed.name}. `}
        {describeReasons(
          // The next sowings go by the pickings, and all else by the ground.
          key.includes(':adjust:sowings:') ? why : why.map((r) => aboutTheGround(r, names)),
          names,
        )}
      </p>
      <p className="mt-2">
        {describeReasons(because, names)} {alsoWords(adjustment)}
      </p>
      <Dialog
        open={isChoosing}
        onClose={() => setChoosing(false)}
        title="Other ways"
        closeLabel="Back"
      >
        <List label="Other ways">
          {others.map((other) => (
            <ListRow
              key={other.key}
              title={other.title}
              detail={`${describeReasons(parted(other.reasons)[1], names)} ${alsoWords(other)}`}
              onSelect={() => !isSaving && onAccept(other)}
            />
          ))}
        </List>
      </Dialog>
    </Notice>
  );
}

/** 'You get a job: Pot on the leeks, today.' */
const jobWords = ({ jobs = [] }: PlanAdjustment, today: ISODate): string =>
  jobs
    .map(
      ({ title, due }) => `You get a job: ${title}, ${due === today ? 'today' : formatDay(due)}.`,
    )
    .join(' ');

/** What matters to the next crop is the ground, which can be later than the first picking or sooner. */
function aboutTheGround(reason: Reason, names: ReasonNames): Reason {
  if (reason.kind !== 'drift' || Math.round(reason.days) === 0) return reason;
  const how = `about ${formatSpell(Math.abs(reason.days))} ${reason.days > 0 ? 'later' : 'sooner'}`;
  const who = names.planting?.(reason.plantingId);
  const text = `${who ? `${who}: the` : 'The'} ground comes free ${how} than planned`;
  return { kind: 'text', text };
}

/** What is the matter comes first and is the same for all the ways out. */
const THE_MATTER: readonly Reason['kind'][] = [
  'drift',
  'weather-pace',
  'own-record',
  'observation',
  'ends-with',
  'follow-on',
  'no-show',
];

function parted(reasons: readonly Reason[]): [Reason[], Reason[]] {
  const at = reasons.findIndex(({ kind }) => !THE_MATTER.includes(kind));
  return at < 0 ? [[...reasons], []] : [reasons.slice(0, at), reasons.slice(at)];
}
