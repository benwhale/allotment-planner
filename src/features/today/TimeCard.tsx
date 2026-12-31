import {
  frostMinutes,
  hasChoice,
  jobTitle,
  jobWords,
  leftForLater,
  nameList,
  visitLeft,
  visitWords,
  waitWords,
} from '@/domain/tasks';
import { Card, List, ListRow } from '@/ui/Card';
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
  const { agenda, visit, choose, frost, records, plot } = useDay();
  const round = useRound();
  if (!visit && !hasChoice({ agenda, water: round.all })) return null;

  const strip = (value: string | undefined) => (
    <SegmentedControl
      label="How long do you have?"
      showLabel
      value={value}
      options={[...TIMES, ALL]}
      onChange={(chosen) => choose(chosen === ALL.value ? null : Number(chosen))}
    />
  );
  if (!visit) return <More label="Pick jobs for the time you have">{strip(ALL.value)}</More>;

  const water = { beds: round.stops.length, units: round.units };
  const left = visitLeft(visit.agenda, frost, water, records, plot.defaults);
  const isDone = left.beds + left.jobs + left.crops === 0 && frostMinutes(frost) === 0;
  return (
    <Card title="In the time you have">
      <div className="flex flex-col gap-3">
        {/* With nothing chosen, the same time can be chosen again. */}
        {strip(isDone ? undefined : String(visit.minutes))}
        <p>{visitWords(left, visit.minutes)}</p>
        <Left beds={round.next.map(({ bedId }) => bedId)} />
      </div>
    </Card>
  );
}

/** What there is no time for, and why each of them can be left. */
function Left({ beds }: { beds: readonly string[] }) {
  const { agenda, visit, today, names, records } = useDay();
  if (!visit) return null;
  const jobs = leftForLater(agenda, visit.keys, today, names, records);
  const count = jobs.length + (beds.length > 0 ? 1 : 0);
  if (count === 0) return null;
  return (
    <More label={`Show ${plural(count, 'job')} left for another day`}>
      <List label="Left for another day">
        {beds.length > 0 && (
          <ListRow
            title={`Water ${nameList(beds.map((id) => names.bed(id) ?? 'a bed'))}`}
            detail="Other beds need it more."
          />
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
