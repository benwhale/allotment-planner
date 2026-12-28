import { Clock } from 'lucide-react';
import { useState } from 'react';
import { monthName, plural } from '@/domain/reasons';
import { type MonthJob, showAgain } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { LogIcon } from '@/ui/icons';
import { TickBox } from '@/ui/TickBox';
import { useDay } from './day';
import { MonthJobDialog } from './MonthJobDialog';
import { doneWords, IN_SETTINGS, showAgainWords } from './said';
import { save } from './save';
import { putOff, settle } from './writes';

/**
 * The upkeep that nothing on the plot asks for by itself, such as cleaning the tools. It is a few
 * jobs a month, and none of them is ever late.
 */
export function MonthCard() {
  const { month, today, records, ticks } = useDay();
  const [isAll, setIsAll] = useState(false);
  const [open, setOpen] = useState<MonthJob | null>(null);
  const { shown, more, done } = month;
  const jobs = isAll ? [...shown, ...more] : shown;

  const onDone = ({ key, title }: MonthJob) => {
    const saving = save(doneWords(title), (label) => settle(label, key, today, records), {
      onUndone: ticks.letGo,
    });
    ticks.tick([key], saving);
  };
  const onLater = (job: MonthJob) => {
    const [{ when, until }] = showAgain(job, today);
    void save(showAgainWords(job.title, when), (label) => putOff(label, [job], until, records), {
      detail: () => IN_SETTINGS,
    });
  };
  return (
    <>
      {shown.length + more.length > 0 && (
        <Card
          title="This month"
          aside={done > 0 && <span className="text-small">{done} done</span>}
        >
          {jobs.length > 0 ? (
            <List label="This month">
              {jobs.map((job) => {
                const isTicked = ticks.isTicked(job.key);
                return (
                  <ListRow
                    key={job.key}
                    lead={
                      <TickBox
                        label={`Done: ${job.title}`}
                        checked={isTicked}
                        onChange={(on) => (on ? onDone(job) : ticks.untick(job.key))}
                      />
                    }
                    title={job.title}
                    detail={job.why}
                    // Nothing more is to be said of one that is ticked off, until it goes.
                    onSelect={() => !isTicked && setOpen(job)}
                    swipe={{
                      right: { label: 'Done', icon: LogIcon, run: () => !isTicked && onDone(job) },
                      left: { label: 'Later', icon: Clock, run: () => !isTicked && onLater(job) },
                    }}
                  />
                );
              })}
            </List>
          ) : (
            <p>You have done {done} this month. The rest can wait.</p>
          )}
          {more.length > 0 && (
            <Button variant="quiet" className="-ml-4" onClick={() => setIsAll(!isAll)}>
              {isAll ? 'Show fewer' : `Show ${more.length} more for this month`}
            </Button>
          )}
        </Card>
      )}
      {open && <MonthJobDialog key={open.key} job={open} onClose={() => setOpen(null)} />}
    </>
  );
}

export function MonthLine() {
  const { month, today } = useDay();
  const { shown, more } = month;
  if (shown.length + more.length === 0) return null;
  // Once four are done none is shown, but the card still leads to the others.
  const what =
    shown.length > 0
      ? `${plural(shown.length, 'small job')} for ${monthName(today)}`
      : `${plural(more.length, 'small job')} that can wait`;
  return <span>{what}.</span>;
}
