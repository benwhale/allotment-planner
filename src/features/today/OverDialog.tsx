import { useNavigate } from 'react-router';
import { useSaving } from '@/app/shell';
import { addDays } from '@/domain/dates';
import { formatDay } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { likelyDay } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { useDay } from './day';
import { laterWords, nothingWords } from './said';
import { save } from './save';
import { finish, giveUp, putOff } from './writes';

/** It is asked about again after so many days while some of it is still there. */
const LOOK_AGAIN_DAYS = 14;

/** What became of a crop that nobody has said anything about by the end of its season. */
export function OverDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { today, records, names } = useDay();
  const navigate = useNavigate();
  const [isSaving, saveOnce] = useSaving();
  const crop = names.crop(task);
  if (!crop) return null;
  const noun = cropNoun(crop);
  const day = likelyDay(task, today);
  const until = addDays(today, LOOK_AGAIN_DAYS);
  const say = (said: string, write: (label: string) => Promise<number | null>) =>
    saveOnce(async () => {
      await save(said, write);
      onClose();
    });
  return (
    <Dialog
      open
      onClose={onClose}
      title={task.title}
      actions={
        <>
          <Button
            disabled={isSaving}
            onClick={() => say(`Noted: ${noun} used up`, (l) => finish(l, [task], day, records))}
          >
            Picked and used
          </Button>
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() => say(nothingWords(crop), (l) => giveUp(l, task, day, records))}
          >
            It came to nothing
          </Button>
          <Button
            variant="secondary"
            disabled={isSaving}
            onClick={() =>
              say(laterWords(`ask about the ${noun}`, until, today), (l) =>
                putOff(l, [task], until, records),
              )
            }
          >
            Some is still there
          </Button>
          <Button
            variant="quiet"
            className="-ml-4 self-start"
            onClick={() => navigate(`/planting/${encodeURIComponent(task.plantingId ?? '')}`)}
          >
            See the {noun}
          </Button>
        </>
      }
    >
      <p>
        Its season ended about {formatDay(task.window.to)}, and nothing has been noted. Once it is
        gone, the ground counts as free. It stays in the history of the bed either way.
      </p>
    </Dialog>
  );
}
