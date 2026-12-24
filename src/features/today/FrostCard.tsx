import { frostWords } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { FrostIcon } from '@/ui/icons';
import { Notice } from '@/ui/Notice';
import { useDay } from './day';
import { save } from './save';
import { useSaving } from './use-saving';
import { settle } from './writes';

/** The frost that would harm something on the plot. Only one for the coming night is urgent. */
export function FrostCard() {
  const { frost, names, records, today } = useDay();
  const [isSaving, saveOnce] = useSaving();
  if (!frost) return null;
  const { title, text } = frostWords(frost, names, today);
  const dealtWith = {
    tonight: frost.plants.every((plant) => plant.isHardeningOff)
      ? 'They’re inside'
      : 'They’re covered',
    later: 'Got it',
    'last-night': 'I’ve checked',
  }[frost.when];
  const onDone = () =>
    saveOnce(async () => {
      await save(`${title}: dealt with`, (label) => settle(label, frost.key, today, records));
    });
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
