import { Camera, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { preparePhoto } from '@/services/photos';
import { Button, IconButton } from '@/ui/Button';
import type { PhotoDraft } from '../writes';
import { Thumbnail } from './Photo';

const keyOf = (draft: PhotoDraft) => ('id' in draft ? draft.id : draft.key);

/** Takes photos with the camera or from the phone. They are made small before they are kept. */
export function PhotoField({
  value,
  onChange,
}: {
  value: readonly PhotoDraft[];
  onChange: (photos: PhotoDraft[]) => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const add = async (files: readonly File[]) => {
    setBusy(true);
    setError('');
    const added: PhotoDraft[] = [];
    for (const file of files) {
      try {
        added.push({ key: crypto.randomUUID(), photo: await preparePhoto(file) });
      } catch {
        setError('That file could not be read as a photo.');
      }
    }
    setBusy(false);
    if (added.length > 0) onChange([...value, ...added]);
  };

  return (
    <div className="flex flex-col items-start gap-3">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {value.map((draft, n) => (
            <li key={keyOf(draft)} className="flex items-start">
              <Thumbnail
                source={'id' in draft ? draft.id : draft.photo.jpeg}
                alt={`Photo ${n + 1}`}
              />
              <IconButton
                icon={X}
                label={`Take photo ${n + 1} away`}
                onClick={() => onChange(value.filter((other) => other !== draft))}
              />
            </li>
          ))}
        </ul>
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label="Photos"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          if (files.length > 0) void add(files);
        }}
      />
      <Button
        variant="secondary"
        icon={Camera}
        disabled={isBusy}
        onClick={() => picker.current?.click()}
      >
        {value.length > 0 ? 'Add another photo' : 'Add a photo'}
      </Button>
      {error && (
        <p role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
