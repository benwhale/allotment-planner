import { useNavigate } from 'react-router';
import { startWords } from '@/domain/schedule';
import { comesFrom, isUsable, isUsedUp, type Packet, startOf, wishesIn } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Box } from '../data';
import { draftOf } from '../model/draft';
import { AMOUNTS, HOW_TO_TEST, packetTitle, planWords, whyWords } from '../model/words';
import { pathToCrop, pathToEditPacket, pathToPlant } from '../paths';
import { say } from '../say';
import { removePacket, saveAmount, saveTested } from '../writes';
import { StateStamp } from './StateStamp';

/** Everything about one packet: how good it is and why, when to sow it, and how much is left. */
export function PacketDialog({
  box,
  packet: kept,
  onClose,
}: {
  box: Box;
  packet: Packet;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { today, frost, beds } = box;
  const { crop, packet, stock, state, reasons } = kept;
  const title = packetTitle(crop, packet);
  const isGone = isUsedUp(packet);
  const inPlan = wishesIn(box).filter((wish) => comesFrom(wish, kept));

  const test = async () => {
    const said = `${title} is still fine`;
    onClose();
    say(said, await saveTested(said, packet, today));
  };
  const remove = async () => {
    const said = `${title} removed from the box`;
    onClose();
    say(said, await removePacket(said, packet));
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          {!isGone && (
            <div className="grid auto-cols-fr grid-flow-col gap-3">
              <Button onClick={() => navigate(pathToPlant(packet))}>
                {stock === 'seeds' ? 'Sow from this' : 'Plant from this'}
              </Button>
              {!isUsable(kept) && (
                <Button variant="secondary" onClick={() => void test()}>
                  Still fine
                </Button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button variant="secondary" onClick={() => navigate(pathToEditPacket(packet.id))}>
              Edit
            </Button>
            <Button variant="secondary" onClick={() => void remove()}>
              Remove
            </Button>
          </div>
        </>
      }
    >
      <div className="flex flex-col items-start gap-4">
        {!isGone && (
          <>
            <div className="flex flex-col items-start gap-1">
              <StateStamp judged={kept} today={today} />
              <p>{whyWords(reasons, box)}</p>
            </div>
            {state === 'test-first' && <p>{HOW_TO_TEST}</p>}
            <p>
              {startWords(crop, startOf(kept, frost, today), today)}. {planWords(inPlan, beds)}
            </p>
          </>
        )}
        <div className="self-stretch">
          <SegmentedControl
            showLabel
            label="How much is left"
            value={draftOf(packet, crop).amount}
            options={AMOUNTS}
            onChange={(amount) => void saveAmount(title, packet, amount, today)}
          />
        </div>
        {packet.quantity && <p>{packet.quantity}</p>}
        {packet.supplier && <p>From {packet.supplier}.</p>}
        {packet.notes && <p className="whitespace-pre-line">{packet.notes}</p>}
        <Button variant="quiet" className="-ml-4" onClick={() => navigate(pathToCrop(packet))}>
          How to grow it
        </Button>
      </div>
    </Dialog>
  );
}
