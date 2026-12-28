/**
 * Brings photos to the other devices (docs/03-architecture.md §8). It runs by itself after the
 * records are in step, one photo at a time, so whatever goes wrong here never holds them up.
 */
import { restorePhotos, shownPhotos } from '@/db/export';
import type { Repo } from '@/db/repo';
import { type AllotmentDb, schemaVersion } from '@/db/schema';
import { NewerVersionError, readSyncedPhoto } from '@/db/sync';
import type { Photo } from '@/domain/types';
import { type Lock, lockFor } from './lock';
import { RemoteError, remoteAt } from './remote';

export type PhotoProblem = 'unreachable' | 'full' | 'update-needed' | 'failed';

export interface PhotoState {
  /** How many are still to be sent or fetched. */
  waiting: number;
  problem: PhotoProblem | null;
}

interface PhotoSyncOptions {
  db: AllotmentDb;
  repo: Pick<Repo, 'getSetting'>;
  url: string;
  request?: typeof fetch;
}

const LENGTH_BYTES = 4;

/** What is known about the photo, then the picture as it is. */
function pack({ jpeg, ...row }: Photo): Uint8Array<ArrayBuffer> {
  const about = new TextEncoder().encode(JSON.stringify({ version: schemaVersion, row }));
  const packed = new Uint8Array(LENGTH_BYTES + about.length + jpeg.byteLength);
  new DataView(packed.buffer).setUint32(0, about.length);
  packed.set(about, LENGTH_BYTES);
  packed.set(new Uint8Array(jpeg), LENGTH_BYTES + about.length);
  return packed;
}

function unpack(packed: Uint8Array<ArrayBuffer>): Photo {
  const start = LENGTH_BYTES + new DataView(packed.buffer).getUint32(0);
  const about = JSON.parse(new TextDecoder().decode(packed.slice(LENGTH_BYTES, start)));
  return readSyncedPhoto({ ...about.row, jpeg: packed.slice(start).buffer }, about.version);
}

/** Problems that the next photo would have too. */
const isGeneral = (e: unknown) =>
  e instanceof RemoteError && (e.problem === 'unreachable' || e.problem === 'unknown-code');

export function createPhotoSync({ db, repo, url, request }: PhotoSyncOptions) {
  let code = '';
  let lock: Lock | undefined;
  const names = new Map<string, string>();
  /** Not tried again before the app is opened anew: they would cost data each minute. */
  const faulty = new Map<string, PhotoProblem>();

  async function lockOf(newCode: string): Promise<Lock> {
    if (lock && code === newCode) return lock;
    lock = await lockFor(newCode);
    code = newCode;
    names.clear();
    faulty.clear();
    return lock;
  }

  /** Goes on where it stopped the last time, because each photo that has got across counts. */
  return async function syncPhotos(tell: (state: PhotoState) => void = () => {}): Promise<void> {
    const paired = await repo.getSetting('sync');
    if (!paired) return tell({ waiting: 0, problem: null });
    const { nameOf, openBytes, closeBytes, token } = await lockOf(paired.code);
    const remote = remoteAt(url, token, request);
    const isStillPaired = async () => (await repo.getSetting('sync'))?.code === paired.code;
    const name = async (id: string) => {
      const known = names.get(id) ?? (await nameOf('photos', id));
      names.set(id, known);
      return known;
    };

    let waiting = 0;
    let problem: PhotoProblem | null = null;
    try {
      const listed = new Set(await remote.photoNames());
      const shown = await shownPhotos(db);
      const here = new Set(await db.photos.toCollection().primaryKeys());
      const toSend: string[] = [];
      const toFetch: string[] = [];
      const unused: string[] = [];
      for (const id of new Set([...shown, ...here])) {
        const isListed = listed.has(await name(id));
        if (!shown.has(id)) {
          if (isListed) unused.push(id);
        } else if (here.has(id) !== isListed) {
          const fault = faulty.get(id);
          if (fault) problem = fault;
          else (isListed ? toFetch : toSend).push(id);
        }
      }
      waiting = toSend.length + toFetch.length;
      tell({ waiting, problem });

      // Only the device where a photo was deleted knows that it is not merely unknown to it.
      for (const id of unused) {
        const isDeleted = ((await db.photos.get(id))?.deletedAt ?? null) !== null;
        if (isDeleted && (await isStillPaired())) await remote.deletePhoto(await name(id));
      }

      /** Whether to go on with others of the same kind. */
      const attempt = async (id: string, work: () => Promise<void>): Promise<boolean> => {
        try {
          await work();
          waiting -= 1;
        } catch (e) {
          if (isGeneral(e)) throw e;
          if (e instanceof RemoteError && e.problem === 'full') {
            problem = 'full';
            return false;
          }
          // It has just been deleted, or its device sends it again.
          if (e instanceof RemoteError && e.problem === 'not-there') return true;
          console.error(e);
          problem = e instanceof NewerVersionError ? 'update-needed' : 'failed';
          faulty.set(id, problem);
          waiting -= 1;
        }
        tell({ waiting, problem });
        return true;
      };

      for (const id of toSend) {
        if (!(await isStillPaired())) return;
        const isGoingOn = await attempt(id, async () => {
          const photo = await db.photos.get(id);
          if (!photo) return;
          // Another device kept the entry that this one deleted.
          const row = { ...photo, deletedAt: null };
          if (photo.deletedAt !== null) await restorePhotos(db, [row]);
          const called = await name(id);
          await remote.putPhoto(called, await closeBytes(called, pack(row)));
        });
        if (!isGoingOn) break;
      }
      for (const id of toFetch) {
        if (!(await isStillPaired())) return;
        await attempt(id, async () => {
          const called = await name(id);
          const photo = unpack(await openBytes(called, await remote.getPhoto(called)));
          if (photo.id !== id) throw new Error('This is another photo');
          if (await isStillPaired()) await restorePhotos(db, [photo]);
        });
      }
    } catch (e) {
      if (!isGeneral(e)) console.error(e);
      problem = isGeneral(e) ? 'unreachable' : 'failed';
    }
    tell({ waiting, problem });
  };
}
