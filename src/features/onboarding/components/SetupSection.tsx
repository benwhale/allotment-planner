import { useSetting } from '@/db';
import { SwitchRow } from '@/ui/Fields';
import { useSteps } from '../data';
import { check } from '../writes';
import { Steps } from './SetupCard';

/** The list of Today, for whoever has put it away there. */
export function SetupSection() {
  const steps = useSteps();
  const checklist = useSetting('onboardingChecklist');
  if (!steps || !checklist) return null;
  const left = steps.filter(({ isDone }) => !isDone);
  if (left.length === 0) return <p>Everything is set up.</p>;
  return (
    <div className="flex flex-col gap-3">
      <Steps steps={left} />
      <SwitchRow
        label="Show it under “No hurry”"
        checked={!checklist.hidden}
        onChange={(isShown) => void check({ hidden: !isShown })}
      />
    </div>
  );
}
