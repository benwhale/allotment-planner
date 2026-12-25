import { useNavigate } from 'react-router';
import { useSetting } from '@/db';
import { plural } from '@/domain/reasons';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { More } from '@/ui/More';
import { showToast } from '@/ui/Toast';
import { useSteps } from '../data';
import type { Step } from '../model/steps';
import { check } from '../writes';

/** What is left to set up, the most useful first. It goes once all is done, or when it is hidden. */
export function SetupCard() {
  const steps = useSteps();
  const checklist = useSetting('onboardingChecklist');
  // The weather asks for the location at the top of the same page.
  const left = steps?.filter(({ id, isDone }) => !isDone && id !== 'location') ?? [];
  const [next, ...others] = left;
  if (!next || checklist?.hidden) return null;
  const hide = async () => {
    await check({ hidden: true });
    showToast({
      title: 'The list is put away',
      detail: 'You can find it in Settings, under Set up.',
      action: { label: 'Undo', run: () => void check({ hidden: false }) },
    });
  };
  const putAway = (
    <Button variant="quiet" className="-ml-4 self-start" onClick={() => void hide()}>
      Put this list away
    </Button>
  );
  return (
    <Card
      title="Set up"
      aside={<span className="text-small">{plural(left.length, 'thing')} to do</span>}
    >
      <Steps steps={[next]} />
      {others.length > 0 ? (
        <More label={`Show ${others.length} more`}>
          <Steps steps={others} />
          {putAway}
        </More>
      ) : (
        putAway
      )}
    </Card>
  );
}

export function Steps({ steps }: { steps: readonly Step[] }) {
  const navigate = useNavigate();
  return (
    <List>
      {steps.map(({ id, title, detail, to }) => (
        <ListRow key={id} title={title} detail={detail} onSelect={() => navigate(to)} />
      ))}
    </List>
  );
}
