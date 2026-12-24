import { type FrostWatch, frostWords } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { FrostIcon } from '@/ui/icons';
import { Notice } from '@/ui/Notice';
import { useDay } from './day';
import { save } from './save';
import { useSaving } from './use-saving';
import { settle } from './writes';

/** The frost that would harm something on the plot. */
export function FrostCard() {
  const { frost } = useDay();
  // Each warning has a button of its own, which stays off once it was pressed.
  return frost && <Warning key={frost.key} frost={frost} />;
}

/** Only a frost tonight is urgent. */
function Warning({ frost }: { frost: FrostWatch }) {
  const { names, records, today } = useDay();
  const [isSaving, saveOnce, letAgain] = useSaving();
  const { title, text } = frostWords(frost, names, today);
  const dealtWith = {
    tonight: frost.plants.every((plant) => plant.isHardeningOff)
      ? 'They’re inside'
      : 'They’re covered',
    later: 'Got it',
    'last-night': 'I’ve checked',
  }[frost.when];
  const onDone = () =>
    saveOnce(() =>
      save(`${title}: dealt with`, (label) => settle(label, frost.key, today, records), {
        onUndone: letAgain,
      }),
    );
  return (
    <Notice
      icon={FrostIcon}
      title={title}
      urgent={frost.when === 'tonight'}
      action={
        <Button variant="secondary" disabled={isSaving} onClick={onDone}>
          {dealtWith}
        </Button>
      }
    >
      {text}
    </Notice>
  );
}
