import { useSaving } from '@/app/shell';
import { capital } from '@/domain/reasons';
import { inMonth, type MonthJob, midSentence, monthJobWhen, showAgain } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { More } from '@/ui/More';
import { useDay } from './day';
import { doneWords, IN_SETTINGS, showAgainWords } from './said';
import { save } from './save';
import { drop, putOff, settle } from './writes';

type Write = (label: string) => Promise<number | null>;

/** All there is to a general job: why, how, when, who says so, and when to hear of it again. */
export function MonthJobDialog({ job, onClose }: { job: MonthJob; onClose: () => void }) {
  const { today, records } = useDay();
  const [isSaving, saveOnce] = useSaving();
  const { key, title, why, how, sources } = job;

  const act = (said: string, write: Write, detail = '') =>
    saveOnce(async () => {
      await save(said, write, { detail: () => detail });
      onClose();
    });
  const again = [
    ...showAgain(job, today).map(({ when, until }) => ({
      label: capital(inMonth(when)),
      said: showAgainWords(title, when),
      write: (label: string) => putOff(label, [job], until, records),
    })),
    {
      label: 'Never',
      said: `Hidden for good: ${midSentence(title)}`,
      write: (label: string) => drop(label, [job], records),
    },
  ];
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button
            disabled={isSaving}
            onClick={() => act(doneWords(title), (label) => settle(label, key, today, records))}
          >
            Done
          </Button>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-small font-semibold">Or show it again</legend>
            <div className="grid grid-cols-2 gap-3">
              {again.map(({ label, said, write }) => (
                <Button
                  key={label}
                  variant="secondary"
                  disabled={isSaving}
                  onClick={() => act(said, write, IN_SETTINGS)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </fieldset>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p>{why}</p>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          {how.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ul>
        <p>{monthJobWhen(job)}</p>
        <More label="Where this comes from">
          <ul>
            {sources.map(({ name, page }) => (
              <li key={page}>
                <a
                  href={page}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-12 min-w-12 items-center font-semibold text-leaf underline underline-offset-4"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        </More>
      </div>
    </Dialog>
  );
}
