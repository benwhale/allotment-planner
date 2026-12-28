import { useEffect } from 'react';
import { useSaving } from '@/app/shell';
import {
  type FrostShift,
  type FrostWatch,
  frostGoneWords,
  frostWords,
  tapKeys,
} from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { FrostIcon } from '@/ui/icons';
import { Notice } from '@/ui/Notice';
import { useDay } from './day';
import { save } from './save';
import { forgetFrost, rememberFrost, settle } from './writes';

/** The app asks for a new one every three hours. */
const FRESH_MS = 6 * 3_600_000;

/** The frost that would harm something on the plot, and what the forecast has made of it since. */
export function FrostCard() {
  const { frost, frostLook, records, today } = useDay();
  const { news, shift, comparedWith, outdated, forecastAt } = frostLook;
  useEffect(() => {
    if (news) void rememberFrost(news, comparedWith);
  }, [news, comparedWith]);
  useEffect(() => {
    // An old forecast, as on a computer that was off for days, must not undo a tap on the phone.
    const isFresh = forecastAt !== null && Date.now() - forecastAt < FRESH_MS;
    if (isFresh && outdated.length > 0) void forgetFrost(outdated, records);
  }, [outdated, forecastAt, records]);

  // Each warning has a button of its own, which stays off once it was pressed.
  if (frost) return <Warning key={tapKeys(frost).join()} frost={frost} shift={shift} />;
  if (shift?.next !== null) return null;
  // A frost can come back and go again, which is worth saying on another day.
  const key = `alert:frost-gone:${shift.date}:${today}`;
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
      action={<DealtWith keys={tapKeys(frost)} title={title} label={dealtWith} />}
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
      action={<DealtWith keys={[taskKey]} title={title} label="Got it" />}
    >
      {text}
    </Notice>
  );
}

function DealtWith({ keys, title, label }: { keys: string[]; title: string; label: string }) {
  const { records, today } = useDay();
  const [isSaving, saveOnce, letAgain] = useSaving();
  const onDone = () =>
    saveOnce(() =>
      save(`${title}: dealt with`, (said) => settle(said, keys, today, records), {
        onUndone: letAgain,
      }),
    );
  return (
    <Button variant="secondary" disabled={isSaving} onClick={onDone}>
      {label}
    </Button>
  );
}
