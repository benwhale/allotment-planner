import { Camera, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { preparePhoto } from '@/services/photos';
import { Button, IconButton } from '@/ui/Button';
import type { PhotoDraft } from '../writes';
import { type FormDraft, useDraftField } from './form-draft';
import { Thumbnail } from './Photo';

const keyOf = (draft: PhotoDraft) => ('id' in draft ? draft.id : draft.key);

/** The photos of a form. They are made small before they are kept, and until then it cannot be saved. */
export function usePhotoDrafts(draft: FormDraft, before: readonly string[] = []) {
  const [photos, setPhotos] = useDraftField<PhotoDraft[]>(
    draft,
    'photos',
    before.map((id) => ({ id })),
  );
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const add = async (files: readonly File[]) => {
    setBusy(true);
    setError('');
    for (const file of files) {
      try {
        const draft = { key: crypto.randomUUID(), photo: await preparePhoto(file) };
        // To what is there by now: others may have been taken away in the meantime.
        setPhotos((now) => [...now, draft]);
      } catch {
        setError('That file could not be read as a photo.');
      }
    }
    setBusy(false);
  };
  const remove = (draft: PhotoDraft) => setPhotos((now) => now.filter((other) => other !== draft));
  return { photos, isBusy, error, add, remove };
}

/** Takes photos with the camera or from the phone. */
export function PhotoField({
  drafts: { photos, isBusy, error, add, remove },
}: {
  drafts: ReturnType<typeof usePhotoDrafts>;
}) {
  const picker = useRef<HTMLInputElement>(null);

  return (
    <div className="flex flex-col items-start gap-3">
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {photos.map((draft, n) => (
            <li key={keyOf(draft)} className="flex items-start">
              <Thumbnail
                source={'id' in draft ? draft.id : draft.photo.jpeg}
                alt={`Photo ${n + 1}`}
              />
              <IconButton
                icon={X}
                label={`Take photo ${n + 1} away`}
                onClick={() => remove(draft)}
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
        {isBusy ? 'Getting it ready' : photos.length > 0 ? 'Add another photo' : 'Add a photo'}
      </Button>
      {error && (
        <p role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
    </div>
  );
}
