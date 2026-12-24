import { useState } from 'react';
import { useNavigate } from 'react-router';
import { describeReasons } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { customIdOf, type Job, jobTitle, jobWords, laterDays, placeWords } from '@/domain/tasks';
import type { Mulch, Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { CustomJobDialog } from './CustomJobDialog';
import { useDay } from './day';
import { doneWords, inside, laterWords } from './said';
import { save } from './save';
import { Words } from './Words';
import { type Answers, drop, finish, putOff, questionOf } from './writes';

const MULCHES: readonly { value: Exclude<Mulch, 'none'>; label: string }[] = [
  { value: 'compost', label: 'Compost' },
  { value: 'straw', label: 'Straw' },
  { value: 'woodchip', label: 'Woodchip' },
  { value: 'membrane', label: 'Sheet' },
];

/** All there is to a job: why, where, when it was done, or when to hear of it again. */
export function JobDialog({ job, onClose }: { job: Job; onClose: () => void }) {
  const { today, records, names, reasonNames } = useDay();
  const navigate = useNavigate();
  const { tasks } = job;
  const [first] = tasks;
  const [chosen, setChosen] = useState<readonly Task[]>(tasks);
  const [doneOn, setDoneOn] = useState(today);
  const [answers, setAnswers] = useState<Answers>(() => usualAnswers(records.amendments));
  const [isChanging, setIsChanging] = useState(false);

  const own = records.customTasks.find((row) => row.id === customIdOf(first));
  if (isChanging && own) return <CustomJobDialog row={own} onClose={onClose} />;

  const title = jobTitle(job, names);
  /** Of the places that are ticked, which may be fewer. */
  const said = () => jobTitle({ ...job, tasks: chosen as Job['tasks'] }, names);
  const words = jobWords(job, today, names);
  const question = questionOf(first);
  const crop = names.crop(first);
  const isWaiting = first.kind === 'wait';
  const isFuture = doneOn > today;

  const act = async (words: string, write: (label: string) => Promise<number | null>) => {
    await save(words, write);
    onClose();
  };
  const onDone = () =>
    act(doneWords(said()), (label) => finish(label, chosen, doneOn, records, answers));

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button
            disabled={chosen.length === 0 || isFuture}
            variant={isWaiting ? 'secondary' : 'primary'}
            onClick={() => void onDone()}
          >
            {isWaiting ? 'I did it anyway' : 'Done'}
          </Button>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-small font-semibold">Or show it again</legend>
            <div className="grid grid-cols-2 gap-3">
              {laterDays(today).map(({ label, until }) => (
                <Button
                  key={until}
                  variant="secondary"
                  onClick={() =>
                    void act(laterWords(said(), until, today), (words) =>
                      putOff(words, chosen, until, records),
                    )
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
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
            <Button
              variant="quiet"
              className="-mx-4"
              onClick={() =>
                void act(`${own ? 'Deleted' : 'Not needed'}: ${inside(said())}`, (label) =>
                  drop(label, chosen, records),
                )
              }
            >
              {own ? 'Delete it' : 'Not needed'}
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          <Words {...words} why={describeReasons(first.reasons, reasonNames) || words.why} />
        </p>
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
            error={isFuture ? 'That day is still to come.' : undefined}
            value={doneOn}
            onChange={(e) => e.target.value && setDoneOn(e.target.value)}
          />
        </More>
      </div>
    </Dialog>
  );
}

/** The mulch that was used last. */
function usualAnswers(amendments: readonly { date: string; mulch?: Answers['mulch'] }[]): Answers {
  const last = amendments
    .filter((a) => a.mulch !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1);
  return { mulch: last?.mulch ?? 'compost', ph: 6.5 };
}
