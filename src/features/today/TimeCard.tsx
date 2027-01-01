import {
  hasChoice,
  jobTitle,
  jobWords,
  leftForLater,
  nameList,
  visitLeft,
  visitWords,
  waitWords,
} from '@/domain/tasks';
import { List, ListRow } from '@/ui/Card';
import { plural } from '@/ui/format';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { useDay } from './day';
import { useRound } from './round';

const TIMES = [
  { value: '30', label: '30 min' },
  { value: '60', label: '1 hour' },
  { value: '120', label: '2 hours' },
];
const ALL = { value: 'all', label: 'All' };

/** Asks how long somebody has. The blocks after it then have only what fits. */
export function TimeCard() {
  const { agenda, visit, choose, frost, records, plot, names } = useDay();
  const round = useRound();
  if (!visit && !hasChoice({ agenda, water: round.all })) return null;

  const water = {
    beds: round.stops.length,
    units: round.units,
    urgentUnits: round.all.urgentUnits,
  };
  const left = visit && visitLeft(visit.agenda, frost, water, records, plot.defaults);
  const isDone = left && !left.isFrost && left.beds + left.jobs + left.crops === 0;
  // With nothing chosen, the same time can be chosen again.
  const chosen = isDone ? undefined : String(visit?.minutes ?? ALL.value);
  return (
    <More label="Pick jobs for the time you have" isOpen={visit !== null}>
      <div className="flex flex-col gap-3">
        <SegmentedControl
          label="How long do you have?"
          showLabel
          value={chosen}
          options={[...TIMES, ALL]}
          onChange={(value) => choose(value === ALL.value ? null : Number(value))}
        />
        {visit && left && (
          <>
            <p>{visitWords(left, visit.minutes)}</p>
            <Left
              beds={round.next.map((bed) => {
                const name = names.bed(bed.bedId) ?? 'a bed';
                // The last one of the round may get only some of its water.
                return round.stops.some((stop) => stop.bed === bed) ? `the rest of ${name}` : name;
              })}
            />
          </>
        )}
      </div>
    </More>
  );
}

/** What there is no time for, and why each of them can be left. */
function Left({ beds }: { beds: readonly string[] }) {
  const { agenda, visit, today, names, records } = useDay();
  if (!visit) return null;
  const jobs = leftForLater(agenda, visit, today, names, records);
  const count = jobs.length + (beds.length > 0 ? 1 : 0);
  if (count === 0) return null;
  return (
    <More label={`Show ${plural(count, 'job')} left for another day`}>
      <List label="Left for another day">
        {beds.length > 0 && (
          <ListRow title={`Water ${nameList(beds)}`} detail="What needs it most comes first." />
        )}
        {jobs.map(({ job, why }) => {
          const { where } = jobWords(job, today, names);
          return (
            <ListRow
              key={job.id}
              title={jobTitle(job, names)}
              detail={`${where && `${where}. `}${waitWords(why)}`}
            />
          );
        })}
      </List>
    </More>
  );
}
