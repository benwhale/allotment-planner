import { useState } from 'react';
import { useNavigate } from 'react-router';
import { startWords } from '@/domain/schedule';
import {
  countWord,
  isUsable,
  isUsedUp,
  type Packet,
  plannedIn,
  startOf,
  whyWords,
} from '@/domain/seeds';
import { PhotoButton, usePhotoPicker } from '@/services/photos/PhotoField';
import { Photos } from '@/services/photos/Photos';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper } from '@/ui/Fields';
import { SeedStamp } from '@/ui/SeedStamp';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Box } from '../data';
import { draftOf } from '../model/draft';
import { AMOUNTS, HOW_TO_TEST, packetTitle, planWords } from '../model/words';
import { pathToCrop, pathToEditPacket, pathToPlant } from '../paths';
import { say } from '../say';
import { addPhotos, removePacket, saveAmount, saveCount, saveTested } from '../writes';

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
  const start = startOf(kept, frost, today);

  const photoIds = packet.photoIds ?? [];
  // Until a photo is ready, whatever leaves the packet or changes it waits, so that it is not lost.
  const picker = usePhotoPicker((photos) => addPhotos(`${title}: photo added`, packet, photos));

  const test = async () => {
    const said = `${title} is still fine`;
    onClose();
    say(said, await saveTested(said, packet, today));
  };
  const finish = async () => {
    const said = `${title} is used up`;
    onClose();
    say(said, await saveAmount(said, packet, 'empty', today));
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
              <Button disabled={picker.isBusy} onClick={() => navigate(pathToPlant(packet, start))}>
                {stock === 'seeds' ? 'Sow from this' : 'Plant from this'}
              </Button>
              {!isUsable(kept) && (
                <Button variant="secondary" disabled={picker.isBusy} onClick={() => void test()}>
                  Still fine
                </Button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              disabled={picker.isBusy}
              onClick={() => navigate(pathToEditPacket(packet.id))}
            >
              Edit
            </Button>
            <Button variant="secondary" disabled={picker.isBusy} onClick={() => void remove()}>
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
              <SeedStamp judged={kept} today={today} />
              <p>{whyWords(reasons, box)}</p>
            </div>
            {state === 'test-first' && <p>{HOW_TO_TEST}</p>}
            <p>
              {startWords(crop, start, today)}. {planWords(plannedIn(box)(kept), beds)}
            </p>
          </>
        )}
        <div className="flex flex-col items-stretch self-stretch">
          {packet.count !== undefined && !isGone ? (
            <CountLeft
              label={`How many ${countWord(stock, packet)} are left`}
              count={packet.count}
              isBusy={picker.isBusy}
              onChange={(count) => void saveCount(title, packet, count)}
              onNone={() => void finish()}
            />
          ) : (
            <SegmentedControl
              showLabel
              label="How much is left"
              value={draftOf(packet, crop).amount}
              options={AMOUNTS}
              onChange={(amount) => void saveAmount(title, packet, amount, today)}
            />
          )}
        </div>
        <div className="flex flex-col items-start">
          <Photos ids={photoIds} about={title} />
          <PhotoButton picker={picker} hasPhotos={photoIds.length > 0} />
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

/** What was counted goes down by the number, so that no stray tap can lose it. */
function CountLeft({
  label,
  count,
  isBusy,
  onChange,
  onNone,
}: {
  label: string;
  count: number;
  isBusy: boolean;
  onChange: (count: number) => void;
  onNone: () => void;
}) {
  // While a button is held down, the number runs ahead of what is saved.
  const [left, setLeft] = useState(count);
  return (
    <>
      <Stepper label={label} value={left} min={1} onChange={setLeft} onCommit={onChange} />
      <Button variant="quiet" className="-ml-4 self-start" disabled={isBusy} onClick={onNone}>
        None left
      </Button>
    </>
  );
}
