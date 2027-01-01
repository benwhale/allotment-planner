import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { compostWords } from '@/domain/condition';
import { describeReasons } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import {
  customIdOf,
  type Job,
  jobTitle,
  jobWords,
  laterDays,
  midSentence,
  placeWords,
} from '@/domain/tasks';
import type { ISODate, Mulch, Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { CustomJobDialog } from './CustomJobDialog';
import { useDay } from './day';
import { NothingDialog } from './NothingDialog';
import { SettingOutLines } from './SettingOutLines';
import { doneWords, laterWords, seeSpace, whereWords } from './said';
import { save } from './save';
import { useDateProblem } from './use-date-problem';
import { Words } from './Words';
import {
  type Answers,
  canComeToNothing,
  drop,
  finish,
  leaveOut,
  putOff,
  questionOf,
  startsCrop,
  usualAnswers,
} from './writes';

const MULCHES: readonly { value: Exclude<Mulch, 'none'>; label: string }[] = [
  { value: 'compost', label: 'Compost' },
  { value: 'straw', label: 'Straw' },
  { value: 'woodchip', label: 'Woodchip' },
  { value: 'membrane', label: 'Sheet' },
];

/** All there is to a job: why, where, when it was done, or when to hear of it again. */
export function JobDialog({
  job,
  onClose,
  onDone,
}: {
  job: Job;
  onClose: () => void;
  /** Hears which of the places were done, and when. */
  onDone?: (tasks: readonly Task[], on: ISODate) => void;
}) {
  const { today, records, names, reasonNames } = useDay();
  const navigate = useNavigate();
  const { tasks } = job;
  const [first] = tasks;
  const [chosen, setChosen] = useState<readonly Task[]>(tasks);
  const [doneOn, setDoneOn] = useState(today);
  const [answers, setAnswers] = useState<Answers>(() => usualAnswers(records.amendments));
  const [isChanging, setIsChanging] = useState(false);
  const [isFailing, setFailing] = useState(false);
  const [isSaving, saveOnce] = useSaving();
  const problemOn = useDateProblem();

  const own = records.customTasks.find((row) => row.id === customIdOf(first));
  if (isFailing) return <NothingDialog task={first} onClose={onClose} />;
  if (isChanging && own) return <CustomJobDialog row={own} onClose={onClose} />;

  const title = jobTitle(job, names);
  const words = jobWords(job, today, names);
  const question = questionOf(first);
  const crop = names.crop(first);
  const isStart = startsCrop(first);
  const isWaiting = first.kind === 'wait';
  const problem =
    doneOn > today
      ? 'That day is still to come.'
      : chosen.map((task) => problemOn(task, doneOn)).find(Boolean);
  const compost = compostWords(chosen, { ...records, crops: records.library.crop }, today);
  const days = laterDays(today, job.window, first.lastChance);

  /** Does it for the places that are ticked, which may be fewer. */
  const act = (
    words: (title: string) => string,
    write: (label: string) => Promise<number | null>,
    otherAction?: ReturnType<typeof seeSpace>,
    after?: () => void,
  ) => {
    const part = { ...job, tasks: chosen as Job['tasks'] };
    saveOnce(async () => {
      const detail = () => whereWords(part, today, names);
      await save(words(jobTitle(part, names)), write, {
        detail,
        ...(otherAction && { otherAction }),
      });
      onClose();
      after?.();
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button
            disabled={isSaving || chosen.length === 0 || Boolean(problem)}
            variant={isWaiting ? 'secondary' : 'primary'}
            onClick={() =>
              act(
                doneWords,
                (label) => finish(label, chosen, doneOn, records, answers),
                undefined,
                () => onDone?.(chosen, doneOn),
              )
            }
          >
            {isWaiting ? 'I did it anyway' : 'Done'}
          </Button>
          {days.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-small font-semibold">Or show it again</legend>
              <div className="grid grid-cols-2 gap-3">
                {days.map(({ label, until }) => (
                  <Button
                    key={until}
                    variant="secondary"
                    disabled={isSaving || chosen.length === 0}
                    onClick={() =>
                      act(
                        (title) => laterWords(title, until, today),
                        (words) => putOff(words, chosen, until, records),
                      )
                    }
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-wrap justify-between gap-x-3">
            {first.plantingId && crop && first.kind !== 'condition' && (
              <Button
                variant="quiet"
                className="-ml-4"
                onClick={() => navigate(`/planting/${encodeURIComponent(first.plantingId ?? '')}`)}
              >
                See the {cropNoun(crop)}
              </Button>
            )}
            {own && (
              <Button variant="quiet" className="-ml-4" onClick={() => setIsChanging(true)}>
                Change it
              </Button>
            )}
            {first.kind === 'clear' &&
              tasks.length === 1 &&
              crop &&
              canComeToNothing(crop, first.plantingId, records) && (
                <Button
                  variant="quiet"
                  className="-ml-4"
                  disabled={isSaving}
                  onClick={() => setFailing(true)}
                >
                  It came to nothing
                </Button>
              )}
            <Button
              variant="quiet"
              className="-mx-4"
              disabled={isSaving || chosen.length === 0}
              onClick={() =>
                isStart
                  ? act(
                      (title) => `Left out this year: ${midSentence(title)}`,
                      (label) => leaveOut(label, chosen, records),
                      seeSpace(
                        records.plantings.find(({ id }) => id === chosen[0]?.plantingId),
                        navigate,
                      ),
                    )
                  : act(
                      (title) => `${own ? 'Deleted' : 'Not needed'}: ${midSentence(title)}`,
                      (label) => drop(label, chosen, records),
                    )
              }
            >
              {own ? 'Delete it' : isStart ? 'Not this year' : 'Not needed'}
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          <Words {...words} why={describeReasons(first.reasons, reasonNames) || words.why} />
        </p>
        <SettingOutLines tasks={tasks.length > 1 ? chosen : tasks} />
        {compost && <p>{compost}</p>}
        {tasks.length > 1 && (
          <fieldset>
            <legend className="mb-2 text-small font-semibold">Where</legend>
            <div className="flex flex-wrap gap-3">
              {tasks.map((task) => {
                const isChosen = chosen.includes(task);
                return (
                  <Chip
                    key={task.key}
                    selected={isChosen}
                    onClick={() =>
                      setChosen(
                        tasks.filter((other) =>
                          other === task ? !isChosen : chosen.includes(other),
                        ),
                      )
                    }
                  >
                    {placeWords(task, names)}
                  </Chip>
                );
              })}
            </div>
          </fieldset>
        )}
        {question === 'mulch' && (
          <SegmentedControl
            label="What with"
            showLabel
            value={answers.mulch ?? 'compost'}
            options={MULCHES}
            onChange={(mulch) => setAnswers({ ...answers, mulch })}
          />
        )}
        {question === 'ph' && (
          <Stepper
            label="pH reading"
            min={3}
            max={10}
            step={0.1}
            value={answers.ph ?? 6.5}
            onChange={(ph) => setAnswers({ ...answers, ph: Math.round(ph * 10) / 10 })}
          />
        )}
        <More label="It was on another day">
          <TextField
            type="date"
            label="Done on"
            max={today}
            error={problem}
            value={doneOn}
            onChange={(e) => e.target.value && setDoneOn(e.target.value)}
          />
        </More>
      </div>
    </Dialog>
  );
}
