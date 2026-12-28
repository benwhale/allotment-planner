import { useState } from 'react';
import { saved, useToday } from '@/app/shell';
import { daysBetween } from '@/domain/dates';
import { editWindow, logStage } from '@/domain/schedule';
import type { ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { TextField } from '@/ui/Fields';
import { plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { TickBox } from '@/ui/TickBox';
import type { Grown, Series } from '../model/grown';
import {
  canMove,
  dateProblem,
  effectWords,
  movedAlong,
  planProblem,
  type Step,
  shifted,
  startAfter,
  stepsOf,
} from '../model/steps';
import { cropLabel, dayWords } from '../model/words';
import { moveStage, resetStage } from '../writes';
import { useStep } from './use-step';

/** The steps from sowing to clearing. A tick says it was done today, and a tap opens its date. */
export function Steps({ grown, series }: { grown: Grown; series: Series | null }) {
  const today = useToday();
  const log = useStep(grown);
  const [open, setOpen] = useState<Step | null>(null);
  return (
    <>
      <ul aria-label="Steps" className="divide-y divide-line">
        {stepsOf(grown, today).map((step) => {
          const isDone = step.state === 'done';
          return (
            <li key={step.stage} className="flex items-center gap-1">
              {step.isUnnoted ? (
                // It was done before today, so only its date is left to say.
                <span aria-hidden className="-ml-2.5 size-12 shrink-0" />
              ) : (
                <TickBox
                  label={isDone ? step.label : `${step.label}: done today`}
                  checked={isDone}
                  onChange={(is) => void log(step.stage, is ? today : null)}
                />
              )}
              <button
                type="button"
                onClick={() => setOpen(step)}
                className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 py-2 text-left hover:bg-wash active:bg-wash"
              >
                <span className={step.state === 'next' ? 'font-semibold' : undefined}>
                  {step.label}
                </span>
                <span className="text-right font-semibold underline decoration-(length:--stroke) underline-offset-4">
                  {step.when}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {open && (
        <StepDialog
          key={open.stage}
          grown={grown}
          series={series}
          step={open}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

/** Changes the day that a step was done, or the day that it is planned for. */
function StepDialog({
  grown,
  series,
  step,
  onClose,
}: {
  grown: Grown;
  series: Series | null;
  step: Step;
  onClose: () => void;
}) {
  const today = useToday();
  const log = useStep(grown);
  const { crop, planting, ctx } = grown;
  const movable = canMove(step) ? step : null;
  const [isPlan, setPlan] = useState(movable !== null && step.isPlanned);
  const [from, setFrom] = useState<ISODate>(step.window.from);
  // Today would be wrong for what was done before anybody noted it, so nothing is filled in.
  const guess = step.isUnnoted ? '' : today;
  const [doneOn, setDoneOn] = useState<ISODate | ''>(
    step.state === 'done' ? step.window.from : guess,
  );
  const [isWithLater, setWithLater] = useState(false);
  const along = series ? movedAlong(series, step.stage) : [];
  const days = daysBetween(step.window.from, from);

  const move = isPlan ? movable : null;
  const isBlank = !move && !doneOn;
  const change = move
    ? editWindow(planting, move.stage, shifted(step.window, days), ctx)
    : logStage(planting, step.stage, doneOn || null, crop);
  const problem = move
    ? planProblem(grown, step, from, change, today)
    : isBlank
      ? undefined
      : dateProblem(grown, step.stage, doneOn, today);
  const effect = problem || isBlank ? undefined : effectWords(grown, change, today);

  const save = async () => {
    const those = isWithLater ? along : [grown];
    const start = startAfter(grown, change, step.stage, today) ?? from;
    const title =
      those.length > 1
        ? `${cropLabel(crop)}: ${plural(those.length, 'sowing')} moved`
        : `${cropLabel(crop)}: ${step.label.toLowerCase()} from ${dayWords(start, today)}`;
    const isSaved = !move
      ? await log(step.stage, doneOn)
      : (days === 0 && step.isPlanned) ||
        (await saved(title, moveStage(those, move.stage, days, title)));
    if (isSaved) onClose();
  };
  const reset = async (label: string) => {
    if (move && (await saved(label, resetStage(grown, move.stage, label)))) onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={step.label}
      actions={
        <>
          <Button disabled={isBlank || Boolean(problem)} onClick={() => void save()}>
            Save
          </Button>
          {move && step.reset && (
            <Button variant="secondary" onClick={() => void reset(step.reset?.said ?? '')}>
              {step.reset.todo}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {movable && (
          <SegmentedControl
            label="What to change"
            value={isPlan ? 'plan' : 'done'}
            options={[
              { value: 'plan', label: 'Change the plan' },
              { value: 'done', label: 'It’s done' },
            ]}
            onChange={(value) => setPlan(value === 'plan')}
          />
        )}
        {move ? (
          <TextField
            type="date"
            label="From"
            hint={effect}
            error={problem}
            value={from}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        ) : (
          <TextField
            type="date"
            label="Done on"
            hint={effect}
            error={problem}
            max={today}
            value={doneOn}
            onChange={(e) => e.target.value && setDoneOn(e.target.value)}
          />
        )}
        {move && along.length > 1 && (
          <SegmentedControl
            label="Which sowings"
            showLabel
            value={isWithLater ? 'later' : 'one'}
            options={[
              { value: 'one', label: 'Only this one' },
              { value: 'later', label: 'This and later ones' },
            ]}
            onChange={(value) => setWithLater(value === 'later')}
          />
        )}
      </div>
    </Dialog>
  );
}
