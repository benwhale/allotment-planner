import { useSaving, useToday } from '@/app/shell';
import { useRows } from '@/db';
import { areMonthJobsOn, MONTH_KEY, midSentence, type PutAway, putAwayJobs } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { SwitchRow } from '@/ui/Fields';
import { save } from './save';
import { bringBack, drop } from './writes';

/** The general jobs of Today, for whoever wants none of them, or wants one back. */
export function MonthSection() {
  const today = useToday();
  const taskStates = useRows('taskStates');
  const [isSaving, saveOnce, letAgain] = useSaving();
  if (!taskStates) return null;

  const onSwitch = (on: boolean) =>
    saveOnce(async () => {
      if (on) await bringBack('Jobs for the month shown', MONTH_KEY, { taskStates });
      else await drop('Jobs for the month hidden', [{ key: MONTH_KEY }], { taskStates });
      letAgain();
    });
  const onShowAgain = ({ key, title }: PutAway) =>
    saveOnce(async () => {
      await save(`Shown again: ${midSentence(title)}`, (label) =>
        bringBack(label, key, { taskStates }),
      );
      letAgain();
    });
  const putAway = putAwayJobs(taskStates, today);
  return (
    <div className="flex flex-col gap-3">
      <p>
        Seasonal upkeep, such as cleaning your tools. You’ll see up to four a month under “No hurry”
        on Today.
      </p>
      <SwitchRow
        label="Show them under “No hurry”"
        checked={areMonthJobsOn(taskStates)}
        disabled={isSaving}
        onChange={onSwitch}
      />
      {putAway.length > 0 && (
        <List label="Put off or hidden">
          {putAway.map((job) => (
            <ListRow
              key={job.key}
              title={job.title}
              detail={`${job.detail}.`}
              action={
                <Button
                  variant="secondary"
                  aria-label={`Show again: ${job.title}`}
                  className="shrink-0"
                  disabled={isSaving}
                  onClick={() => onShowAgain(job)}
                >
                  Show again
                </Button>
              }
            />
          ))}
        </List>
      )}
    </div>
  );
}
