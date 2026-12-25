import { useEffect, useState } from 'react';
import { type Amount, countWord, leftWords, type Used, usedIn } from '@/domain/seeds';
import type { ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper } from '@/ui/Fields';
import { plantingsIn, useLatestSteps, useSeedBox } from '../data';
import { amountsAfter, heldWords, packetTitle } from '../model/words';
import { say } from '../say';
import { saveLeft } from '../writes';

/**
 * Asks how much is left in a packet when something has been sown or planted from it, on whichever
 * page that was ticked off. It can be skipped, and is asked once for each time.
 */
export function HowMuchLeft() {
  const box = useSeedBox();
  const steps = useLatestSteps();
  const latest = steps && (steps[0]?.id ?? 0);
  // Only what is done from now on is worth a question, and not what was done in another window.
  const [since, setSince] = useState(latest);
  if (since === undefined && latest !== undefined) setSince(latest);
  useEffect(() => {
    if (latest !== undefined && document.hidden) setSince(latest);
  }, [latest]);
  const [settled, setSettled] = useState<readonly string[]>([]);
  if (!box || !steps || since === undefined) return null;

  const [due] = steps
    .filter(({ id, undoneSeq }) => id > since && undoneSeq === null)
    .reverse()
    .flatMap((step) =>
      usedIn(plantingsIn(step), box).map((used) => ({
        key: `${step.id} ${used.packet.packet.id}`,
        used,
      })),
    )
    .filter(({ key }) => !settled.includes(key));
  if (!due) return null;
  return (
    <Question
      key={due.key}
      used={due.used}
      today={box.today}
      onDone={() => setSettled((before) => [...before, due.key])}
    />
  );
}

function Question({ used, today, onDone }: { used: Used; today: ISODate; onDone: () => void }) {
  const { crop, packet, stock } = used.packet;
  const title = packetTitle(crop, packet);
  const [count, setCount] = useState(used.left);
  const save = async (left: Amount | number) => {
    const now = typeof left === 'number' ? { ...packet, count: left } : { amount: left };
    const said = `${title}: ${leftWords(now)}`;
    onDone();
    say(said, await saveLeft(said, used, left, today));
  };
  return (
    <Dialog
      open
      isUnasked
      onClose={onDone}
      closeLabel="Skip"
      title="How much is left?"
      actions={
        count === undefined ? (
          <div className="grid auto-cols-fr grid-flow-col gap-3">
            {amountsAfter(packet).map(({ value, label }) => (
              <Button key={value} variant="secondary" onClick={() => void save(value)}>
                {label}
              </Button>
            ))}
          </div>
        ) : (
          <Button onClick={() => void save(count > 0 ? count : 'empty')}>Save</Button>
        )
      }
    >
      <div className="flex flex-col gap-3">
        <p>{heldWords(used)}</p>
        {count !== undefined && (
          <Stepper
            label={`How many ${countWord(stock, packet)} are left`}
            value={count}
            min={0}
            onChange={setCount}
          />
        )}
      </div>
    </Dialog>
  );
}
