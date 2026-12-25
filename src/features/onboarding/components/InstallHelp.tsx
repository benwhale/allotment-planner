import { Check, Download, Share } from 'lucide-react';
import { useToday } from '@/app/shell';
import { canShareFiles, saveBackup } from '@/services/backup';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Notice } from '@/ui/Notice';
import { showToast } from '@/ui/Toast';
import { install, useIsInstalled, useWay } from '../install';
import { keepsOwnRecords, type Way } from '../model/platform';

const steps: Record<Exclude<Way, 'prompt'>, readonly { title: string; detail?: string }[]> = {
  safari: [
    {
      title: 'Tap the three dots, then Share',
      detail: 'They are beside the address. If the Share button is there itself, tap that.',
    },
    { title: 'Tap “Add to Home Screen”', detail: 'It is further down, so scroll the list.' },
    { title: 'Tap “Add”', detail: 'Leave “Open as Web App” switched on.' },
  ],
  ios: [
    { title: 'Tap the Share button', detail: 'It is beside the address, or in the menu.' },
    {
      title: 'Tap “Add to Home Screen”',
      detail:
        'It is further down, so scroll the list. If it is not there, open this page in Safari.',
    },
    { title: 'Tap “Add”' },
  ],
  dock: [
    {
      title: 'In the File menu, choose “Add to Dock”',
      detail: 'The Share button of Safari has it too.',
    },
    { title: 'Click “Add”' },
  ],
  menu: [
    { title: 'Open the menu of your browser', detail: 'Mostly three dots, at the top or bottom.' },
    {
      title: 'Tap “Install app” or “Add to Home screen”',
      detail: 'On a computer it can be an icon at the end of the address instead.',
    },
  ],
};

/** Where the app is to be found then. */
export const placeFor = (way: Way): string =>
  way === 'dock' ? 'in your Dock' : 'on your home screen';

/** How the app gets onto the home screen, in the words of the browser that it is open in. */
export function InstallHelp({ hasRecords }: { hasRecords: boolean }) {
  const isInstalled = useIsInstalled();
  const way = useWay();
  if (isInstalled) {
    return (
      <p className="flex items-center gap-3">
        <Check aria-hidden className="size-6 shrink-0" />
        It is {placeFor(way)}, and works there without a signal.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {/* Before the steps, because afterwards it is too late to do that first. */}
      {hasRecords && keepsOwnRecords(way) && <SeparateRecords way={way} />}
      <p>The app then opens like any other, fills the whole screen, and works without a signal.</p>
      {way === 'prompt' ? (
        <Button icon={Download} className="self-start" onClick={() => void install()}>
          Install the app
        </Button>
      ) : (
        <List label="Steps">
          {steps[way].map(({ title, detail }, i) => (
            <ListRow
              key={title}
              picture={<span className="block w-6 text-center text-heading">{i + 1}</span>}
              title={title}
              detail={detail}
            />
          ))}
        </List>
      )}
    </div>
  );
}

/** The app there does not see what was entered in the browser before. */
function SeparateRecords({ way }: { way: Way }) {
  const today = useToday();
  const isMac = way === 'dock'; // whose share sheet cannot save a file
  const share = async () => {
    try {
      if (await saveBackup(canShareFiles() && !isMac ? 'share' : 'download', today)) {
        showToast({ title: 'Backup made' });
      }
    } catch {
      showToast({ title: 'The backup could not be made', detail: 'Please try again.' });
    }
  };
  return (
    <Notice
      icon={Share}
      title="Take your records with you"
      action={
        <Button variant="secondary" onClick={() => void share()}>
          Make a backup
        </Button>
      }
    >
      The app {placeFor(way)} keeps its own records. Make a backup here first
      {isMac ? '' : ', save it to Files'}, and restore it there, in Settings under Backup.
    </Notice>
  );
}
