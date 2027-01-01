/** Photos in the journal and of seed packets: made small before they are kept, and saved to a file of their own. */
import { liveQuery } from 'dexie';
import { db, type NewRecord, restorePhotos, shownPhotos } from '@/db';
import { dateInZone } from '@/domain/dates';
import type { Photo } from '@/domain/types';
import { readZip, writeZip } from './zip';

export type NewPhoto = NewRecord<'photos'>;

/** The longest side of a photo that is kept, in pixels. */
export const LONGEST_PX = 1600;
const QUALITY = 0.82;

/** The size that a photo is kept at: as it is, or with its longest side at the most allowed. */
export function fitted(width: number, height: number, longest = LONGEST_PX) {
  const scale = Math.min(1, longest / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Draws the photo anew at the size that is kept. What the camera wrote into the file stays behind,
 * and with it the place where it was taken. Throws when the file is no picture.
 */
export async function preparePhoto(file: File): Promise<NewPhoto> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const { width, height } = fitted(picture.width, picture.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')?.drawImage(picture, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/jpeg', QUALITY),
    );
    if (!blob) throw new Error('The photo could not be drawn');
    return { jpeg: await blob.arrayBuffer(), width, height, takenAt: file.lastModified };
  } finally {
    picture.close();
  }
}

export const pictureOf = ({ jpeg }: Pick<Photo, 'jpeg'>): Blob =>
  new Blob([jpeg], { type: 'image/jpeg' });

/**
 * The picture of a photo that an entry shows, or null when it is not on this device. It is also there
 * when it was deleted here, because another device can have kept its entry.
 */
async function readPhoto(id: string): Promise<Blob | null> {
  const row = await db.photos.get(id);
  return row ? pictureOf(row) : null;
}

/** Tells what `readPhoto` finds, until there is a picture: it may still come from another device. */
export function followPhoto(id: string, tell: (picture: Blob | null) => void): () => void {
  const following = liveQuery(() => readPhoto(id)).subscribe({
    next: (picture) => {
      if (picture) queueMicrotask(() => following.unsubscribe());
      tell(picture);
    },
    error: () => tell(null),
  });
  return () => following.unsubscribe();
}

/** '2027-07-15_<id>_1600x1200.jpg': all that is needed to put it back. */
const nameOf = ({ id, width, height, takenAt }: Omit<Photo, 'jpeg'>) =>
  `${dateInZone(takenAt)}_${id}_${width}x${height}.jpg`;
const NAME = /^(\d{4}-\d{2}-\d{2})_([\w-]+)_(\d+)x(\d+)\.jpg$/;

/** What is kept, without the pictures, which may be many. */
export async function listPhotos(): Promise<{ rows: Omit<Photo, 'jpeg'>[]; bytes: number }> {
  const rows: Omit<Photo, 'jpeg'>[] = [];
  let bytes = 0;
  const shown = await shownPhotos(db);
  await db.photos.each(({ jpeg, ...row }) => {
    if (row.deletedAt !== null && !shown.has(row.id)) return;
    rows.push(row);
    bytes += jpeg.byteLength;
  });
  return { rows, bytes };
}

export async function photosFile(today: string): Promise<File> {
  const { rows } = await listPhotos();
  const zip = await writeZip(rows.map(nameOf), async (index) => {
    const row = rows[index];
    return row ? readPhoto(row.id) : null;
  });
  return new File([zip], `allotment-photos-${today}.zip`, { type: 'application/zip' });
}

/** Puts back what a file of photos holds. Returns how many were new, or null for another file. */
export async function loadPhotos(file: File): Promise<number | null> {
  const files = readZip(await file.arrayBuffer());
  const photos = files?.flatMap(({ name, bytes }): Photo[] => {
    const [, date, id, width, height] = NAME.exec(name) ?? [];
    if (!date || !id) return [];
    const takenAt = Date.parse(`${date}T12:00:00Z`);
    return [
      {
        id,
        jpeg: bytes.slice().buffer,
        width: Number(width),
        height: Number(height),
        takenAt,
        createdAt: takenAt,
        updatedAt: takenAt,
        deletedAt: null,
        rev: 1,
      },
    ];
  });
  if (!photos || photos.length === 0) return null;
  return restorePhotos(db, photos);
}
