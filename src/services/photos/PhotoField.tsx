import { Camera, X } from 'lucide-react';
import { type Dispatch, type SetStateAction, useRef, useState } from 'react';
import { Button, IconButton } from '@/ui/Button';
import { type NewPhoto, preparePhoto } from '.';
import type { PhotoDraft } from './drafts';
import { Thumbnail } from './Photos';

const keyOf = (draft: PhotoDraft) => ('id' in draft ? draft.id : draft.key);

/** Makes the files that were chosen small, and hands them on together. */
export function usePhotoPicker(onReady: (photos: NewPhoto[]) => unknown) {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const add = async (files: readonly File[]) => {
    setBusy(true);
    setError('');
    try {
      const photos: NewPhoto[] = [];
      for (const file of files) {
        try {
          photos.push(await preparePhoto(file));
        } catch {
          setError('That file could not be read as a photo.');
        }
      }
      if (photos.length > 0) await onReady(photos);
    } finally {
      setBusy(false);
    }
  };
  return { isBusy, error, add };
}

/**
 * The photos of a form, kept in the state that it gives. They are made small before they are kept,
 * and until then it cannot be saved.
 */
export function usePhotoDrafts([photos, setPhotos]: readonly [
  PhotoDraft[],
  Dispatch<SetStateAction<PhotoDraft[]>>,
]) {
  const [hadPhotos] = useState(() => photos.flatMap((draft) => ('id' in draft ? [draft.id] : [])));
  // To what is there by now: others may have been taken away in the meantime.
  const picker = usePhotoPicker((added) =>
    setPhotos((now) => [...now, ...added.map((photo) => ({ key: crypto.randomUUID(), photo }))]),
  );
  const remove = (draft: PhotoDraft) => setPhotos((now) => now.filter((other) => other !== draft));
  return { ...picker, photos, hadPhotos, remove };
}

/** Takes photos with the camera or from the phone. */
export function PhotoButton({
  picker: { isBusy, error, add },
  hasPhotos,
}: {
  picker: ReturnType<typeof usePhotoPicker>;
  hasPhotos: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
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
        onClick={() => input.current?.click()}
      >
        {isBusy ? 'Getting it ready' : hasPhotos ? 'Add another photo' : 'Add a photo'}
      </Button>
      {error && (
        <p role="alert" className="text-small font-semibold text-alert">
          {error}
        </p>
      )}
    </>
  );
}

/** The photos of a form, each with a way to take it out again, and the button for more. */
export function PhotoField({ drafts }: { drafts: ReturnType<typeof usePhotoDrafts> }) {
  const { photos, remove } = drafts;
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
      <PhotoButton picker={drafts} hasPhotos={photos.length > 0} />
    </div>
  );
}
