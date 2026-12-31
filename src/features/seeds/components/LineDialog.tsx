import { useNavigate } from 'react-router';
import { cropCount } from '@/domain/schedule';
import {
  boughtFor,
  enoughKey,
  isUsedUp,
  notGrowingKey,
  type ReplaceLine,
  wantedTitle,
  whyWords,
} from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import type { Box } from '../data';
import { HOW_TO_TEST, isToTest, wishWords } from '../model/words';
import { pathToEditPacket } from '../paths';
import { say } from '../say';
import { dismiss, savePacket, saveTested } from '../writes';

/** Why something is on the shopping list, what waits for it, and the three ways to settle it. */
export function LineDialog({
  box,
  line,
  onClose,
}: {
  box: Box;
  line: ReplaceLine;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { beds, taskStates, today } = box;
  const { crop, packet, wishes, why, seasonYear } = line;
  const title = wantedTitle(line);

  const buy = async () => {
    const said = `${title} added to the box`;
    onClose();
    const { packetId, historyId } = await savePacket(said, { packet: boughtFor(line, box) });
    say(said, historyId, {
      otherAction: { label: 'Change it', run: () => navigate(pathToEditPacket(packetId)) },
    });
  };
  /** For old seed that is a test that it passed. Too little of it is simply enough after all. */
  const keep = async () => {
    if (!packet) return;
    const said = `${title} is still fine`;
    onClose();
    const saving =
      why === 'low'
        ? dismiss(said, enoughKey(packet.id, seasonYear), taskStates)
        : saveTested(said, packet, today);
    say(said, await saving);
  };
  const drop = async () => {
    const said = `${title} is off the list for ${seasonYear}`;
    onClose();
    say(said, await dismiss(said, notGrowingKey(line), taskStates));
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button onClick={() => void buy()}>Bought it</Button>
          {packet && !isUsedUp(packet) && (
            <Button variant="secondary" onClick={() => void keep()}>
              {why === 'low' ? 'It is enough' : 'Still fine'}
            </Button>
          )}
          <Button variant="secondary" onClick={() => void drop()}>
            {wishes.length > 0 ? 'Not buying it' : 'Not growing it'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p>{whyWords(line.reasons, box)}</p>
        {isToTest(line) && <p>{HOW_TO_TEST}</p>}
        {wishes.length > 0 && (
          <div>
            <h3 className="font-sans text-small font-semibold">In your plan</h3>
            <List label="In your plan">
              {wishes.map((wish) => (
                <ListRow
                  key={wish.planting?.id ?? wish.item?.id}
                  title={wishWords(wish, beds)}
                  detail={
                    wish.planting?.plantCount &&
                    `About ${cropCount(crop, wish.planting.plantCount)}`
                  }
                />
              ))}
            </List>
          </div>
        )}
      </div>
    </Dialog>
  );
}
