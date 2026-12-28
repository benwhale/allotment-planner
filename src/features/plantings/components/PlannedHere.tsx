import { useSaving, useToday } from '@/app/shell';
import type { StageKey } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { TickBox } from '@/ui/TickBox';
import { type Grown, nameOf } from '../model/grown';
import { startsAhead } from '../model/steps';
import { useStep } from './use-step';

/**
 * What the bed is waiting for: plans, and what stands in pots. Somebody who logs a sowing has often
 * planned it, and then it is a step of that plan, and not a second planting.
 */
export function PlannedHere({ all, onDone }: { all: readonly Grown[]; onDone: () => void }) {
  const today = useToday();
  const ahead = startsAhead(all, today);
  if (ahead.length === 0) return null;
  return (
    <section>
      <h3 className="border-t-(length:--stroke) border-rule pt-3 pb-1 text-lead">
        Planned for this bed
      </h3>
      <p>Was it one of these? Tick it, and it is dated today.</p>
      <List label="Planned for this bed">
        {ahead.map(({ grown, step }) => (
          <Row
            key={grown.row.id}
            grown={grown}
            stage={step.stage}
            words={`${step.label}, ${step.when}`}
            onDone={onDone}
          />
        ))}
      </List>
    </section>
  );
}

function Row({
  grown,
  stage,
  words,
  onDone,
}: {
  grown: Grown;
  stage: StageKey;
  words: string;
  onDone: () => void;
}) {
  const today = useToday();
  const log = useStep(grown);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const save = async () => {
    const isDone = await log(stage, today);
    if (isDone) onDone();
    else letAgain();
  };
  return (
    <ListRow
      lead={
        <TickBox
          label={`Done today: ${nameOf(grown)}, ${words}`}
          checked={isSaving}
          onChange={() => !isSaving && saveOnce(save)}
        />
      }
      title={nameOf(grown)}
      detail={words}
    />
  );
}
