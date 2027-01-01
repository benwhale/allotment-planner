import { Download, Share, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useToday } from '@/app/shell';
import { canShareFiles, handOver } from '@/services/backup';
import { listPhotos, loadPhotos, photosFile } from '@/services/photos';
import { Button } from '@/ui/Button';
import { plural } from '@/ui/format';
import { showToast } from '@/ui/Toast';

const megabytes = (bytes: number) =>
  bytes < 1e6 ? 'less than 1 MB' : `about ${Math.round(bytes / 1e6)} MB`;

/** The photos of the journal and the seed box, in a file of their own beside the backup. */
export function PhotosSection() {
  const today = useToday();
  const picker = useRef<HTMLInputElement>(null);
  const [kept, setKept] = useState<{ count: number; bytes: number }>();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const count = async () => {
    const { rows, bytes } = await listPhotos();
    setKept({ count: rows.length, bytes });
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, and after a file was loaded
  useEffect(() => void count(), []);

  const attempt = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch {
      setError(failed);
    }
    setBusy(false);
  };
  const save = (how: 'share' | 'download') =>
    attempt(async () => {
      const isDone = await handOver(await photosFile(today), how, 'Allotment photos');
      if (isDone) showToast({ title: how === 'share' ? 'Photos shared' : 'Photos saved' });
    }, 'The file could not be made. Please try again.');
  const load = (file: File) =>
    attempt(async () => {
      const added = await loadPhotos(file);
      if (added === null) return setError('That file isn’t a file of photos from this app.');
      showToast({
        title: added === 0 ? 'All of them were here already' : `${plural(added, 'photo')} loaded`,
      });
      await count();
    }, 'That file could not be read.');

  return (
    <div className="flex flex-col items-start gap-3">
      <p>
        {kept && kept.count > 0
          ? `You have ${plural(kept.count, 'photo')}, ${megabytes(kept.bytes)}. `
          : 'Photos that you add to the journal and to seed packets are kept on your own devices. '}
        A backup leaves them out, so save them in a file of their own.
      </p>
      {kept && kept.count > 0 && (
        <>
          {canShareFiles() && (
            <Button icon={Share} disabled={isBusy} onClick={() => void save('share')}>
              Share photos
            </Button>
          )}
          <Button
            variant="secondary"
            icon={Download}
            disabled={isBusy}
            onClick={() => void save('download')}
          >
            Save photos
          </Button>
        </>
      )}
      <Button
        variant="secondary"
        icon={Upload}
        disabled={isBusy}
        onClick={() => picker.current?.click()}
      >
        Load photos
      </Button>
      <input
        ref={picker}
        type="file"
        accept=".zip,application/zip"
        hidden
        aria-label="File of photos"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void load(file);
        }}
      />
      {error && (
        <p role="alert" className="font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
