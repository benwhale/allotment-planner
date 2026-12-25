import { useState } from 'react';
import { useSaving } from '@/app/shell';
import { isAskingAfter, withHarvests } from '@/domain/schedule';
import { type Job, jobTitle, jobWords, likelyDay } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { TickBox } from '@/ui/TickBox';
import { useDay } from './day';
import { save } from './save';
import { Words } from './Words';
import { catchUp, questionOf, usualAnswers } from './writes';

type Rest = 'keep' | 'drop';
const RESTS: readonly { value: Rest; label: string }[] = [
  { value: 'keep', label: 'Keep them' },
  { value: 'drop', label: 'Drop them' },
];

/** After a while away: one list of what is overdue, to tick what was done and settle the rest. */
export function CatchUpDialog({ jobs, onClose }: { jobs: readonly Job[]; onClose: () => void }) {
  const { today, names, records } = useDay();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [rest, setRest] = useState<Rest>('keep');
  const [isSaving, saveOnce] = useSaving();
  // Nobody can say afterwards what a test showed.
  const known = jobs.filter(({ tasks }) => !tasks.some((task) => questionOf(task) === 'ph'));
  const isAll = known.every(({ id }) => ticked.has(id));
  const left = jobs.filter(({ id }) => !ticked.has(id));

  const onTick = (id: string, on: boolean) => {
    const next = new Set(ticked);
    if (on) next.add(id);
    else next.delete(id);
    setTicked(next);
  };
  const onSave = () =>
    saveOnce(async () => {
      const done = jobs
        .filter(({ id }) => ticked.has(id))
        .flatMap(({ tasks }) =>
          tasks.map((task) => {
            const row = records.plantings.find(({ id }) => id === task.plantingId);
            const planting = row && withHarvests(row, records.harvests);
            return [task, likelyDay(task, today, planting)] as const;
          }),
        )
        // What came first in the life of a crop is written down first.
        .sort(([, a], [, b]) => a.localeCompare(b));
      const letGo = rest === 'drop' ? left.flatMap(({ tasks }) => tasks) : [];
      const said = [
        ticked.size > 0 && `${plural(ticked.size, 'job')} done`,
        letGo.length > 0 && `${left.length} dropped`,
      ];
      await save(`Caught up: ${said.filter(Boolean).join(', ')}`, (label) =>
        catchUp(label, { done, letGo }, today, records, usualAnswers(records.amendments)),
      );
      onClose();
    });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Catch up"
      actions={
        <Button
          disabled={isSaving || (ticked.size === 0 && (rest === 'keep' || left.length === 0))}
          onClick={onSave}
        >
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <p>
          Tick what has been done. It is noted for about the day that it was due, and you can change
          a date on the page of the crop.
        </p>
        <Button
          variant="secondary"
          onClick={() => setTicked(new Set(isAll ? [] : known.map(({ id }) => id)))}
        >
          {isAll ? 'Tick none' : 'Tick all'}
        </Button>
        <List label="Overdue jobs">
          {jobs.map((job) => {
            const title = titleIn(job, jobTitle(job, names));
            const words = jobWords(job, today, names);
            return (
              <ListRow
                key={job.id}
                lead={
                  <TickBox
                    label={`Done: ${[title, words.where].filter(Boolean).join(', ')}`}
                    checked={ticked.has(job.id)}
                    disabled={!known.includes(job)}
                    onChange={(on) => onTick(job.id, on)}
                  />
                }
                title={title}
                detail={<Words {...words} why="" />}
              />
            );
          })}
        </List>
        {rest === 'drop' && left.some(({ tasks: [first] }) => first.kind === 'custom') && (
          <p>
            Jobs that you wrote yourself are deleted, but one that repeats waits for its next time.
          </p>
        )}
        {left.length > 0 && (
          <SegmentedControl
            label={ticked.size > 0 ? `The other ${plural(left.length, 'job')}` : 'All of them'}
            showLabel
            value={rest}
            options={RESTS}
            onChange={setRest}
          />
        )}
      </div>
    </Dialog>
  );
}

/** A question cannot be ticked, so it is put as what was done. */
const titleIn = ({ tasks: [first] }: Job, title: string): string =>
  isAskingAfter(first) ? title.replace(/^What became of (.*)\?$/, 'Used up $1') : title;
