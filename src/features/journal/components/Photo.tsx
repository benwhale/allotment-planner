import { useEffect, useState } from 'react';
import { useSetting } from '@/db';
import { followPhoto, pictureOf } from '@/services/photos';
import { Dialog } from '@/ui/Dialog';

/** The address of a picture, for as long as it is shown. Null when the device does not have it. */
function usePicture(source: string | ArrayBuffer): string | null | undefined {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    let made: string | undefined;
    const show = (blob: Blob | null) => {
      made = blob ? URL.createObjectURL(blob) : undefined;
      setUrl(made ?? null);
    };
    let stop = () => {};
    if (typeof source === 'string') stop = followPhoto(source, show);
    else show(pictureOf({ jpeg: source }));
    return () => {
      stop();
      if (made) URL.revokeObjectURL(made);
    };
  }, [source]);
  return url;
}

/** A photo as a square in a row. Its space is there before the picture is. */
export function Thumbnail({ source, alt }: { source: string | ArrayBuffer; alt: string }) {
  const url = usePicture(source);
  return (
    <span className="flex size-20 items-center justify-center overflow-hidden rounded-tag border-(length:--stroke) border-control-line text-center text-small">
      {url && <img src={url} alt={alt} className="size-full object-cover" />}
      {url === null && 'Not here'}
    </span>
  );
}

/** The photos of an entry. Each opens large. */
export function Photos({ ids, about }: { ids: readonly string[]; about: string }) {
  const [openId, setOpenId] = useState<string | null>(null);
  if (ids.length === 0) return null;
  return (
    <>
      <ul className="flex flex-wrap gap-2 pb-3">
        {ids.map((id, n) => (
          <li key={id}>
            <button
              type="button"
              aria-label={`Open photo ${n + 1}: ${about}`}
              onClick={() => setOpenId(id)}
              className="block rounded-tag"
            >
              <Thumbnail source={id} alt="" />
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={openId !== null} onClose={() => setOpenId(null)} title={about}>
        {openId && <Large id={openId} about={about} />}
      </Dialog>
    </>
  );
}

function Large({ id, about }: { id: string; about: string }) {
  const url = usePicture(id);
  const isPaired = Boolean(useSetting('sync'));
  if (url === null && isPaired) {
    return (
      <p>This photo is still on its way from your other device. It comes when both have signal.</p>
    );
  }
  if (url === null) {
    return <p>This photo is not on this device. Load a file of photos in Settings to see it.</p>;
  }
  return url ? <img src={url} alt={about} className="w-full rounded-tag" /> : null;
}
