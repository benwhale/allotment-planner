import { useNavigate } from 'react-router';
import { toastUndo } from '@/app/shell';
import { useRows } from '@/db';
import type { BedSuggestion } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { type Asked, gapsSoon, useSuggestInput } from '../data';
import { forToday, isPutOff } from '../model/today';
import { GAPS } from '../paths';
import { putOff } from '../writes';
import { Suggestions } from './Suggestions';

/** Two crops at most that could go in now, while a bed is empty or about to be. */
export function GapsCard() {
  const found = useGaps();
  return found && <Now {...found} />;
}

function useGaps() {
  const asked = useSuggestInput();
  const taskStates = useRows('taskStates');
  if (!asked || !taskStates || asked.input.records.plantings.length === 0) return null;
  if (isPutOff(taskStates, asked.input.today)) return null;
  const some = forToday(gapsSoon(asked.input), asked.input.today);
  return some.length > 0 ? { asked, some, taskStates } : null;
}

export const GapsLine = () => useGaps() && <span>Ground that is free.</span>;

function Now({
  asked: { input, names },
  some,
  taskStates,
}: {
  asked: Asked;
  some: readonly BedSuggestion[];
  taskStates: Parameters<typeof putOff>[1];
}) {
  const navigate = useNavigate();
  const { today, records } = input;
  const later = async () => {
    toastUndo('Free ground put off for two weeks', await putOff(today, taskStates));
  };
  return (
    <Card title="You have ground free">
      <Suggestions
        label="You have ground free"
        all={some}
        names={names}
        today={today}
        bedName={(id) => records.beds.find((bed) => bed.id === id)?.name}
      />
      <div className="mt-1 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => navigate(GAPS)}>
          See all free ground
        </Button>
        <Button variant="quiet" onClick={() => void later()}>
          Not now
        </Button>
      </div>
    </Card>
  );
}
