import { useEffect } from 'react';
import { useSaving } from '@/app/shell';
import { type FrostShift, type FrostWatch, frostGoneWords, frostWords } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { FrostIcon } from '@/ui/icons';
import { Notice } from '@/ui/Notice';
import { useDay } from './day';
import { save } from './save';
import { rememberFrost, settle } from './writes';

/** The frost that would harm something on the plot, and what the forecast has made of it since. */
export function FrostCard() {
  const { frost, frostLook, records } = useDay();
  const { news, shift, comparedWith } = frostLook;
  useEffect(() => {
    if (news) void rememberFrost(news, comparedWith);
  }, [news, comparedWith]);

  // Each warning has a button of its own, which stays off once it was pressed.
  if (frost) return <Warning key={frost.key} frost={frost} shift={shift} />;
  if (shift?.next !== null) return null;
  const key = `alert:frost-gone:${shift.date}`;
  if (records.taskStates.some(({ taskKey }) => taskKey === key)) return null;
  return <Gone key={key} taskKey={key} shift={shift} />;
}

/** Only a frost tonight is urgent. */
function Warning({ frost, shift }: { frost: FrostWatch; shift: FrostShift | null }) {
  const { names, today } = useDay();
  const { title, text } = frostWords(frost, names, today, shift);
  const dealtWith = {
    tonight: frost.plants.every((plant) => plant.isHardeningOff)
      ? 'They’re inside'
      : 'They’re covered',
    later: 'Got it',
    'last-night': 'I’ve checked',
  }[frost.when];
  return (
    <Notice
      icon={FrostIcon}
      title={title}
      urgent={frost.when === 'tonight'}
      action={<DealtWith taskKey={frost.key} title={title} label={dealtWith} />}
    >
      {text}
    </Notice>
  );
}

/** Whoever got the fleece out hears that it can wait. */
function Gone({ taskKey, shift }: { taskKey: string; shift: FrostShift }) {
  const { today } = useDay();
  const { title, text } = frostGoneWords(shift, today);
  return (
    <Notice
      icon={FrostIcon}
      title={title}
      action={<DealtWith taskKey={taskKey} title={title} label="Got it" />}
    >
      {text}
    </Notice>
  );
}

function DealtWith({ taskKey, title, label }: { taskKey: string; title: string; label: string }) {
  const { records, today } = useDay();
  const [isSaving, saveOnce, letAgain] = useSaving();
  const onDone = () =>
    saveOnce(() =>
      save(`${title}: dealt with`, (said) => settle(said, taskKey, today, records), {
        onUndone: letAgain,
      }),
    );
  return (
    <Button variant="secondary" disabled={isSaving} onClick={onDone}>
      {label}
    </Button>
  );
}
