import { useState } from 'react';
import { useSaving } from '@/app/shell';
import { isAskingAfter, isAskingIf, withHarvests } from '@/domain/schedule';
import {
  customIdOf,
  doneAnswers,
  type Job,
  jobTitle,
  jobWords,
  type WhenAnswer,
} from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { WhenChoice } from '@/ui/WhenChoice';
import { useDay } from './day';
import { save } from './save';
import { useDateProblem } from './use-date-problem';
import { Words } from './Words';
import { catchUp, questionOf, startsCrop } from './writes';

type Verdict = 'done' | 'failed' | 'later' | 'skip';
interface Answer {
  verdict: Verdict;
  when?: WhenAnswer | undefined;
}

const LATER = { value: 'later', label: 'Still to do' } as const;
const SKIP = { value: 'skip', label: 'Skip it' } as const;

/** What can have become of a job. A question gets the answers that fit it. */
function verdictsOn({ tasks: [first] }: Job): readonly { value: Verdict; label: string }[] {
  if (isAskingIf(first)) {
    return [
      { value: 'done', label: 'Yes' },
      { value: 'skip', label: 'No' },
    ];
  }
  if (isAskingAfter(first)) {
    return [
      { value: 'done', label: 'Used up' },
      { value: 'failed', label: 'It failed' },
      { value: 'later', label: 'Still there' },
    ];
  }
  // What was measured, or put down, has to be said as well, and there is no room for that here.
  if (questionOf(first)) return [LATER, SKIP];
  return [{ value: 'done', label: 'Done' }, LATER, SKIP];
}

const apart = ({ tasks }: Job): Job[] =>
  tasks.map((task) => ({ id: task.key, tasks: [task], window: task.window }));

/** Whether the day is written down anywhere, and so has to be asked for. */
const isDated = ({ action }: Task): boolean =>
  action !== undefined && ('stage' in action || 'amendment' in action || 'cover' in action);

const isAnswered = ({ tasks: [first] }: Job, answer: Answer | undefined): boolean =>
  answer !== undefined &&
  (answer.verdict === 'later' ||
    answer.verdict === 'skip' ||
    answer.when !== undefined ||
    !isDated(first));

/**
 * After a while away: what is overdue, to say of each whether it was done and roughly when. Nothing
 * is filled in, and what gets no answer stays as it is.
 */
export function CatchUpDialog({
  jobs: rows,
  onClose,
}: {
  jobs: readonly Job[];
  onClose: () => void;
}) {
  const { today, names, records } = useDay();
  const [answers, setAnswers] = useState<ReadonlyMap<string, Answer>>(new Map());
  const [isSaving, saveOnce] = useSaving();
  const problemOn = useDateProblem();
  // What is one row on Today can have been done in one bed and not in the other.
  const jobs = rows.flatMap(apart);
  const given = jobs.flatMap((job) => {
    const answer = answers.get(job.id);
    return answer ? [{ job, answer }] : [];
  });
  const problemOf = ({ tasks: [task] }: Job, { verdict, when }: Answer) =>
    when && (verdict === 'done' || verdict === 'failed')
      ? problemOn(task, when.date, verdict === 'failed' ? 'clear' : undefined)
      : undefined;
  const lacking = given.filter(({ job, answer }) => !isAnswered(job, answer)).length;
  const isWrong = given.some(({ job, answer }) => problemOf(job, answer));
  const isAnything = given.some(({ answer }) => answer.verdict !== 'later');

  const say = (id: string, answer: Answer) => setAnswers(new Map(answers).set(id, answer));
  const plantingOf = ({ plantingId }: Task) => {
    const row = records.plantings.find(({ id }) => id === plantingId);
    return row && withHarvests(row, records.harvests);
  };
  const whensFor = (task: Task) => doneAnswers(task, today, plantingOf(task));

  const onSave = () =>
    saveOnce(async () => {
      const as = (verdict: Verdict) => given.filter(({ answer }) => answer.verdict === verdict);
      const dated = (verdict: Verdict) =>
        as(verdict)
          .flatMap(({ job, answer }) =>
            job.tasks.map((task) => {
              // For one whose day is written down nowhere, any will do.
              const when = answer.when ?? { date: today, isRough: true };
              return [task, when] as const;
            }),
          )
          // What came first in the life of a crop is written down first.
          .sort(([, a], [, b]) => a.date.localeCompare(b.date));
      const letGo = as('skip').flatMap(({ job }) => job.tasks);
      const count = (verdict: Verdict, words: string) =>
        as(verdict).length > 0 && `${as(verdict).length} ${words}`;
      const said = [count('done', 'done'), count('failed', 'failed'), count('skip', 'left out')];
      await save(`Caught up: ${said.filter(Boolean).join(', ')}`, (label) =>
        catchUp(label, { done: dated('done'), failed: dated('failed'), letGo }, today, records, {}),
      );
      onClose();
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Catch up"
      actions={
        <Button disabled={isSaving || !isAnything || lacking > 0 || isWrong} onClick={onSave}>
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          Say what became of each, and roughly when. Leave out what you don’t know, and it stays on
          your list.
        </p>
        <ul aria-label="Overdue jobs" className="divide-y divide-line">
          {jobs.map((job) => {
            const [first] = job.tasks;
            const title = jobTitle(job, names);
            const words = jobWords(job, today, names);
            const answer = answers.get(job.id);
            const about = [title, words.where].filter(Boolean).join(', ');
            const isWhen =
              isDated(first) && (answer?.verdict === 'done' || answer?.verdict === 'failed');
            return (
              <li key={job.id} className="flex flex-col gap-3 py-4 first:pt-0">
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="text-small">
                    <Words {...words} why="" />
                  </p>
                </div>
                <SegmentedControl
                  label={`What became of it: ${about}`}
                  value={answer?.verdict}
                  options={verdictsOn(job)}
                  onChange={(verdict) => say(job.id, { verdict, when: answer?.when })}
                />
                {questionOf(first) && (
                  <p className="text-small">
                    If you did this, tap it on your list: it needs an answer first.
                  </p>
                )}
                {isWhen && (
                  <WhenChoice
                    label="Roughly when?"
                    options={whensFor(first)}
                    value={answer.when}
                    error={problemOf(job, answer)}
                    today={today}
                    onChange={(when) => say(job.id, { ...answer, when })}
                  />
                )}
                {answer?.verdict === 'skip' && <SkipWords job={job} />}
              </li>
            );
          })}
        </ul>
        {lacking > 0 && (
          <p role="status">Say roughly when for {plural(lacking, 'more job')}, then save.</p>
        )}
      </div>
    </Dialog>
  );
}

/** What it means for what is not a job of a day. */
function SkipWords({ job }: { job: Job }) {
  const { records } = useDay();
  const [first] = job.tasks;
  if (startsCrop(first)) return <p className="text-small">The crop is left out this year.</p>;
  if (first.kind !== 'custom') return null;
  const own = records.customTasks.find(({ id }) => id === customIdOf(first));
  return (
    <p className="text-small">
      {own?.repeat
        ? 'It waits for its next time.'
        : 'You wrote this one yourself, so it is deleted.'}
    </p>
  );
}
