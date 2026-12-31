import { Clock, Hourglass, ListChecks, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { isAskingAfter, isAskingIf } from '@/domain/schedule';
import {
  byPlace,
  isBehind,
  type Job,
  jobTitle,
  jobWords,
  laterDays,
  shortList,
  shortWords,
  takesTime,
  takesWords,
} from '@/domain/tasks';
import type { Task } from '@/domain/types';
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
import { MissedDialog } from './MissedDialog';
import { OverDialog } from './OverDialog';
import { doneWords, laterWords, whereWords } from './said';
import { save } from './save';
import { Words } from './Words';
import { finish, putOff, questionOf } from './writes';

/** What there is to do, a handful at a time. One tap on a box is enough to say that it is done. */
export function JobsCard() {
  const { agenda, today, records, names, ticks, askAfter, visit } = useDay();
  const [isAll, setIsAll] = useState(false);
  const [open, setOpen] = useState<Job | null>(null);
  /** Crops that stood where another has just gone in. */
  const [replaced, setReplaced] = useState<readonly Task[]>([]);
  /** No crop is asked after twice, also when the next tick comes before the answer shows. */
  const asked = useRef(new Map<string, Job['id']>());
  /** Jobs that were ticked, until they are saved or the tick is taken back. */
  const saving = useRef(new Set<string>());
  // Several can be ticked before the first is answered.
  const alsoAsk = ({ id }: Job, tasks: readonly Task[]) => {
    const news = tasks.filter(({ key }) => !asked.current.has(key));
    for (const { key } of news) asked.current.set(key, id);
    if (news.length > 0) setReplaced((all) => [...all, ...news]);
  };
  /** It was not done after all, so what it asked can be asked again. */
  const forget = ({ id }: Job) => {
    saving.current.delete(id);
    for (const [key, by] of asked.current) if (by === id) asked.current.delete(key);
  };
  const [isAdding, setIsAdding] = useState(false);
  const [isCatchingUp, setIsCatchingUp] = useState(false);
  // What there is time for has been picked already, and is no longer than that.
  const short = visit ? { ...visit.agenda, more: 0 } : shortList(agenda);
  const lists = isAll && !visit ? agenda : short;
  const shown = [...lists.overdue, ...lists.today, ...lists.week, ...lists.later];

  const onDone = (job: Job) => {
    // A few have to be asked something first.
    if (job.tasks.some((task) => questionOf(task) || isAskingAfter(task) || isAskingIf(task)))
      return setOpen(job);
    const saved = save(
      doneWords(jobTitle(job, names)),
      (label) => finish(label, job.tasks, today, records),
      {
        detail: () => whereWords(job, today, names),
        onUndone: () => {
          forget(job);
          ticks.letGo();
        },
      },
    );
    ticks.tick([job.id], saved);
    saving.current.add(job.id);
    const before = askAfter(job.tasks, today);
    const settle = () => saving.current.delete(job.id);
    // What went wrong is said by the ticks.
    void saved.then(() => settle() && alsoAsk(job, before), settle);
  };
  const onUntick = (job: Job) => {
    forget(job);
    ticks.untick(job.id);
  };
  const onLater = (job: Job) => {
    const [soonest] = laterDays(today, job.window, job.tasks[0].lastChance);
    if (!soonest) return setOpen(job);
    void save(
      laterWords(jobTitle(job, names), soonest.until, today),
      (label) => putOff(label, job.tasks, soonest.until, records),
      { detail: () => whereWords(job, today, names) },
    );
  };

  const rowFor = (job: Job, isAlone = false) => (
    <JobRow
      key={job.id}
      job={job}
      isAlone={isAlone}
      isTicked={ticks.isTicked(job.id)}
      onTick={(on) => (on ? onDone(job) : onUntick(job))}
      onLater={() => onLater(job)}
      onOpen={() => setOpen(job)}
    />
  );

  return (
    <>
      {lists.closing.length > 0 && (
        <Card title="Last chance this year">
          <List label="Last chance this year">{lists.closing.map((job) => rowFor(job, true))}</List>
        </Card>
      )}
      {shown.length > 0 && (
        <Card title="Jobs">
          <div className="flex flex-col gap-3">
            {byPlace(shown, names).map(({ place, jobs }) => (
              <section key={place}>
                <h3 className="text-small font-semibold">{place}</h3>
                <List label={`Jobs: ${place}`}>{jobs.map((job) => rowFor(job))}</List>
              </section>
            ))}
          </div>
          {!visit && isBehind(agenda) && (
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
        (isAskingIf(open.tasks[0]) ? (
          <MissedDialog key={open.id} task={open.tasks[0]} onClose={() => setOpen(null)} />
        ) : isAskingAfter(open.tasks[0]) ? (
          <OverDialog key={open.id} task={open.tasks[0]} onClose={() => setOpen(null)} />
        ) : open.tasks[0].kind === 'harvest' ? (
          <HarvestDialog key={open.id} task={open.tasks[0]} onClose={() => setOpen(null)} />
        ) : (
          <JobDialog
            key={open.id}
            job={open}
            onClose={() => setOpen(null)}
            onDone={(tasks, on) => alsoAsk(open, askAfter(tasks, on))}
          />
        ))}
      {!open && replaced[0] && (
        <OverDialog
          key={replaced[0].key}
          task={replaced[0]}
          isReplaced
          onClose={() => setReplaced((all) => all.slice(1))}
        />
      )}
      {isAdding && <CustomJobDialog onClose={() => setIsAdding(false)} />}
    </>
  );
}

function JobRow({
  job,
  isAlone,
  isTicked,
  onTick,
  onLater,
  onOpen,
}: {
  job: Job;
  /** It does not stand under the name of its place, so it says it itself. */
  isAlone: boolean;
  isTicked: boolean;
  onTick: (on: boolean) => void;
  onLater: () => void;
  onOpen: () => void;
}) {
  const { today, names, visit, records } = useDay();
  const title = jobTitle(job, names);
  const words = jobWords(job, today, names);
  const { where } = words;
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
      detail={
        <>
          {isAlone ? (
            <Words {...words} why={kind === 'wait' ? words.why : ''} />
          ) : (
            shortWords(job, today, names)
          )}
          {visit && !isWaiting && takesTime(job) && ` ${takesWords(job, records)}`}
        </>
      }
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
