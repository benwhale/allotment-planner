import { saved, useSaving, useToday } from '@/app/shell';
import { useLayout, useRow, useRows } from '@/db';
import { addDays } from '@/domain/dates';
import { cropOf } from '@/domain/forecast';
import { whichOf } from '@/domain/geometry';
import { describeReasons } from '@/domain/reasons';
import type { MilestoneKey, Observation, Task } from '@/domain/types';
import { useObservationPrompts, usePlanAdjustments } from '@/services/forecast';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { More } from '@/ui/More';
import { AdjustmentCard } from './AdjustmentCard';
import { ownerOf, useReasonNames, useWatched, type Watched } from './data';
import { ReadyButtons, useHarvestLog } from './ReadinessTest';
import { finish, observe, type Saved, skip } from './writes';

/** This many proposals at once are enough to think about. The rest come after them. */
const MOST_PROPOSALS = 2;

export function AdjustmentsCard() {
  const all = usePlanAdjustments();
  return all
    ?.filter((a) => !a.alternativeTo)
    .slice(0, MOST_PROPOSALS)
    .map((adjustment) => <AdjustmentCard key={adjustment.key} adjustment={adjustment} />);
}

/** What somebody does not want to answer now can be asked again after this. */
const REST_DAYS = 10;

/** What the forecasts would like to know. Each is one tap. */
export function QuestionsCard() {
  const tasks = useObservationPrompts();
  const [log, askForHarvest] = useHarvestLog();
  const [first, ...others] = tasks ?? [];
  if (!first) return log;
  return (
    <Card title="A question for you">
      <div className="flex flex-col gap-5">
        <Question key={first.key} task={first} onReady={askForHarvest} />
        {others.length > 0 && (
          <More label="One more question">
            {others.map((task) => (
              <Question key={task.key} task={task} onReady={askForHarvest} />
            ))}
          </More>
        )}
        {log}
      </div>
    </Card>
  );
}

interface Answer {
  label: string;
  /** What is said once it is saved. */
  said: string;
  save: (said: string) => Saved;
}

function Question({ task, onReady }: { task: Task; onReady: (one: Watched) => void }) {
  const today = useToday();
  const names = useReasonNames();
  const one = useWatched(task.plantingId ?? task.treeId ?? '');
  const bed = useRow('beds', task.bedId);
  const states = useRows('taskStates');
  const layout = useLayout();
  const [isSaving, saveOnce, letAgain] = useSaving();
  if (!one || !states || !layout) return null;
  const which = whichOf(layout.trees, layout.plot.northBearingDeg).get(task.treeId ?? '');
  const place = 'tree' in one ? which && `${one.tree.name} ${which}` : bed?.name;
  const answers = answersTo(task, one, today, (said) => {
    const until = addDays(today, REST_DAYS);
    return skip(said, task.key, { today, until }, states);
  });
  const onAnswer = ({ said, save }: Answer) =>
    saveOnce(async () => {
      await saved(said, save(said));
      letAgain();
    });
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset needs a legend, and this has a heading
    <div role="group" aria-label={which ? `${task.title} ${place}` : task.title}>
      <h3 className="font-semibold">{task.title}</h3>
      <p>
        {place && `${place}. `}
        {describeReasons(task.reasons, names)}
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {task.action && 'readiness' in task.action && <ReadyButtons one={one} onReady={onReady} />}
        {answers.map((answer) => (
          <Button
            key={answer.label}
            variant={answer.label === 'Skip' ? 'quiet' : 'secondary'}
            className={answer.label === 'Skip' ? '-mx-3' : undefined}
            disabled={isSaving}
            onClick={() => onAnswer(answer)}
          >
            {answer.label}
          </Button>
        ))}
      </div>
    </div>
  );
}

function answersTo(
  task: Task,
  one: Watched,
  today: string,
  onSkip: (said: string) => Saved,
): Answer[] {
  const { action } = task;
  const subject = task.title.replace(/\?$/, '');
  const see = (label: string, sight: Partial<Observation>): Answer => ({
    label,
    said: `${subject}: ${label.toLowerCase()}`,
    save: (said) => observe(said, ownerOf(one), sight, today),
  });
  const pass: Answer = { label: 'Skip', said: 'Skipped for now', save: onSkip };
  if (action && 'readiness' in action) return [pass];
  if (action && 'observe' in action) {
    const milestone: MilestoneKey = action.observe;
    if (milestone === 'germinated') {
      return [
        see('Up', { milestone }),
        see('Patchy', { milestone, extent: 'some' }),
        see('Nothing yet', { milestone, notYet: true }),
        pass,
      ];
    }
    return [see('Yes', { milestone }), see('Not yet', { milestone, notYet: true }), pass];
  }
  if ('tree' in one) return [pass];
  const { id } = one.planting;
  return [
    {
      label: 'Yes, finished',
      said: `${subject}: finished`,
      save: (said) => finish(said, id, cropOf(one), today),
    },
    { label: 'Not yet', said: `${subject}: not yet`, save: onSkip },
  ];
}
