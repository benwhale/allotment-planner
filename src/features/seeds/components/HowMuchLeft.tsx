import { useEffect, useState } from 'react';
import { type Amount, countWord, leftWords, type Used, usedByNow, usedIn } from '@/domain/seeds';
import type { ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper } from '@/ui/Fields';
import { plantingsIn, useLatestSteps, useSeedBox } from '../data';
import { amountsAfter, heldWords, packetTitle } from '../model/words';
import { say } from '../say';
import { saveLeft } from '../writes';

/** A step of the history, and a packet that it took something from. */
interface Due {
  step: number;
  used: Used;
}

/**
 * Asks how much is left in a packet when something has been sown or planted from it, on whichever
 * page that was ticked off. It can be skipped, and is asked once for each time.
 */
export function HowMuchLeft() {
  const box = useSeedBox();
  const steps = useLatestSteps();
  const latest = steps && (steps[0]?.id ?? 0);
  // Only what is done from now on is worth a question, and not what was done in another window.
  const [seen, setSeen] = useState(latest);
  if (seen === undefined && latest !== undefined) setSeen(latest);
  const [waiting, setWaiting] = useState<readonly Due[]>([]);
  // Each step is looked at once, as it comes in. What changes in the box after it, such as another
  // packet that runs out, is no reason to ask about it after all.
  useEffect(() => {
    if (!box || !steps || seen === undefined || latest === undefined || latest <= seen) return;
    setSeen(latest);
    if (document.hidden) return;
    const fresh = steps
      .filter(({ id, undoneSeq }) => id > seen && undoneSeq === null)
      .reverse()
      .flatMap((step) =>
        usedIn(plantingsIn(step), box).map((used): Due => ({ step: step.id, used })),
      );
    if (fresh.length > 0) setWaiting((before) => [...before, ...fresh]);
  }, [box, steps, latest, seen]);

  if (!box || !steps) return null;
  const undone = new Set(steps.filter(({ undoneSeq }) => undoneSeq !== null).map(({ id }) => id));
  const [due] = waiting.flatMap((one) => {
    const used = undone.has(one.step) ? undefined : usedByNow(one.used, box);
    return used ? { one, used } : [];
  });
  if (!due) return null;
  const { one, used } = due;
  return (
    <Question
      key={`${one.step} ${used.packet.packet.id}`}
      used={used}
      today={box.today}
      onDone={() => setWaiting((before) => before.filter((other) => other !== one))}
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
