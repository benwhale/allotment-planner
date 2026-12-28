import { CalendarCheck } from 'lucide-react';
import { useNavigate } from 'react-router';
import { type FilledGap, gaps, type SuggestInput } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { Pairs } from '@/ui/Split';
import { type Asked, useAnswer, useSuggestInput } from '../data';
import { gapWords, isRepeated } from '../model/words';
import { Suggestions } from './Suggestions';

const yearAhead = (input: SuggestInput) => gaps(input);

/** The ground that is free in the year ahead, as a view of Plan, with two crops for each piece. */
export function GapsView() {
  const asked = useSuggestInput();
  const navigate = useNavigate();
  const all = useAnswer(asked?.input, yearAhead);
  if (!asked || !all) return <Loading label="Looking for free ground" />;
  if (asked.input.records.beds.length === 0) {
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No beds yet"
        action={<Button onClick={() => navigate('/plot')}>Go to the plot</Button>}
      >
        Once your beds are on the plot, the ground that is free in them shows here.
      </EmptyState>
    );
  }
  if (all.length === 0) {
    return (
      <EmptyState icon={CalendarCheck} title="No gaps in the year ahead">
        Every bed for crops is in use. Ground that is free for three weeks or more shows here, with
        crops that would fit.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <p>
        Ground that is free for three weeks or more, and what would do best in it.
        {isRepeated(all) &&
          ' Each bed is judged by itself, so a crop can come up more than once. Draft my plan shares your grow list out between the beds.'}
      </p>
      <Pairs>
        {all.map((gap) => (
          <GapPart key={gap.key} gap={gap} asked={asked} />
        ))}
      </Pairs>
    </div>
  );
}

function GapPart({ gap, asked: { input, names } }: { gap: FilledGap; asked: Asked }) {
  const { bed, fillers } = gap;
  return (
    <Card title={bed.name}>
      <p>{gapWords(gap, input.records.crop, input.today)}</p>
      {fillers.length === 0 ? (
        <p className="mt-2">Nothing in the library fits in that time.</p>
      ) : (
        <Suggestions label={`For ${bed.name}`} all={fillers} names={names} today={input.today} />
      )}
    </Card>
  );
}
