import { Clock, Hourglass, ListChecks, Plus } from 'lucide-react';
import { useState } from 'react';
import { isAskingAfter } from '@/domain/schedule';
import {
  byPlace,
  isBehind,
  type Job,
  jobTitle,
  jobWords,
  laterDays,
  shortList,
  shortWords,
} from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { plural } from '@/ui/format';
import { LogIcon } from '@/ui/icons';
import { TickBox } from '@/ui/TickBox';
import { CatchUpDialog } from './CatchUpDialog';
import { CustomJobDialog } from './CustomJobDialog';
import { useDay } from './day';
import { HarvestDialog } from './HarvestDialog';
import { JobDialog } from './JobDialog';
import { OverDialog } from './OverDialog';
import { doneWords, laterWords, whereWords } from './said';
import { save } from './save';
import { finish, putOff, questionOf } from './writes';

/** What there is to do, a handful at a time. One tap on a box is enough to say that it is done. */
export function JobsCard() {
  const { agenda, today, records, names, ticks } = useDay();
  const [isAll, setIsAll] = useState(false);
  const [open, setOpen] = useState<Job | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isCatchingUp, setIsCatchingUp] = useState(false);
  const short = shortList(agenda);
  const lists = isAll ? agenda : short;
  const shown = [...lists.overdue, ...lists.today, ...lists.week, ...lists.later];

  const onDone = (job: Job) => {
    // A few have to be asked something first.
    if (job.tasks.some((task) => questionOf(task) || isAskingAfter(task))) return setOpen(job);
    const saving = save(
      doneWords(jobTitle(job, names)),
      (label) => finish(label, job.tasks, today, records),
      { detail: () => whereWords(job, today, names), onUndone: ticks.letGo },
    );
    ticks.tick([job.id], saving);
  };
  const onLater = (job: Job) => {
    const [soonest] = laterDays(today, job.window);
    if (!soonest) return setOpen(job);
    void save(
      laterWords(jobTitle(job, names), soonest.until, today),
      (label) => putOff(label, job.tasks, soonest.until, records),
      { detail: () => whereWords(job, today, names) },
    );
  };

  return (
    <>
      {shown.length > 0 && (
        <Card title="Jobs">
          <div className="flex flex-col gap-3">
            {byPlace(shown, names).map(({ place, jobs }) => (
              <section key={place}>
                <h3 className="text-small font-semibold">{place}</h3>
                <List label={`Jobs: ${place}`}>
                  {jobs.map((job) => (
                    <JobRow
                      key={job.id}
                      job={job}
                      isTicked={ticks.isTicked(job.id)}
                      onTick={(on) => (on ? onDone(job) : ticks.untick(job.id))}
                      onLater={() => onLater(job)}
                      onOpen={() => setOpen(job)}
                    />
                  ))}
                </List>
              </section>
            ))}
          </div>
          {isBehind(agenda) && (
            <Button
              variant="secondary"
              icon={ListChecks}
              className="mt-3"
              onClick={() => setIsCatchingUp(true)}
            >
              Catch up on all {agenda.overdue.length}
            </Button>
          )}
        </Card>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" icon={Plus} onClick={() => setIsAdding(true)}>
          Add a job
        </Button>
        {short.more > 0 && (
          <Button variant="quiet" className="-mr-4" onClick={() => setIsAll(!isAll)}>
            {isAll ? 'Show fewer' : `Show ${plural(short.more, 'more job')}`}
          </Button>
        )}
      </div>
      {isCatchingUp && (
        <CatchUpDialog jobs={agenda.overdue} onClose={() => setIsCatchingUp(false)} />
      )}
      {open &&
        (isAskingAfter(open.tasks[0]) ? (
          <OverDialog key={open.id} task={open.tasks[0]} onClose={() => setOpen(null)} />
        ) : open.tasks[0].kind === 'harvest' ? (
          <HarvestDialog key={open.id} task={open.tasks[0]} onClose={() => setOpen(null)} />
        ) : (
          <JobDialog key={open.id} job={open} onClose={() => setOpen(null)} />
        ))}
      {isAdding && <CustomJobDialog onClose={() => setIsAdding(false)} />}
    </>
  );
}

function JobRow({
  job,
  isTicked,
  onTick,
  onLater,
  onOpen,
}: {
  job: Job;
  isTicked: boolean;
  onTick: (on: boolean) => void;
  onLater: () => void;
  onOpen: () => void;
}) {
  const { today, names } = useDay();
  const title = jobTitle(job, names);
  const { where } = jobWords(job, today, names);
  // There is nothing to tick off while the weather says to wait, or before a crop is ready. That is
  // the day in the job, which is later than the one in its task when it was put off.
  const [{ kind }] = job.tasks;
  const isWaiting = kind === 'wait' || (kind === 'harvest' && job.window.from > today);
  return (
    <ListRow
      lead={
        isWaiting ? (
          <span className="-ml-2.5 flex size-12 shrink-0 items-center justify-center">
            <Hourglass aria-hidden className="size-6" />
          </span>
        ) : (
          // Several rows can have the same title, such as "Thin the seedlings".
          <TickBox
            label={`Done: ${[title, where].filter(Boolean).join(', ')}`}
            checked={isTicked}
            onChange={onTick}
          />
        )
      }
      title={title}
      detail={shortWords(job, today, names)}
      // Nothing more is to be said of one that is ticked off, until it goes.
      onSelect={() => !isTicked && onOpen()}
      swipe={{
        ...(!isWaiting && {
          right: { label: 'Done', icon: LogIcon, run: () => !isTicked && onTick(true) },
        }),
        left: { label: 'Later', icon: Clock, run: () => !isTicked && onLater() },
      }}
    />
  );
}
