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
  now?: () => number;
}

const LENGTH_BYTES = 4;
const HOUR_MS = 3_600_000;
/** After this, a photo of a deleted entry goes from the service, whoever has the picture. */
const KEPT_MS = 30 * 24 * HOUR_MS;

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

export function createPhotoSync({ db, repo, url, request, now = Date.now }: PhotoSyncOptions) {
  let code = '';
  let lock: Lock | undefined;
  const names = new Map<string, string>();
  /** Not tried again before the app is opened anew: they would cost data each minute. */
  const faulty = new Map<string, PhotoProblem>();

  /** Got stuck the last time, so the others go first. */
  const stuck = new Set<string>();
  /** The service had no room then. Each try would send a whole photo for nothing. */
  let fullAt = Number.NEGATIVE_INFINITY;
  /** What the service had, and when. Asking for it costs a little for each photo. */
  let last: { listed: Set<string>; at: number } | undefined;

  async function lockOf(newCode: string): Promise<Lock> {
    if (lock && code === newCode) return lock;
    lock = await lockFor(newCode);
    code = newCode;
    names.clear();
    faulty.clear();
    stuck.clear();
    fullAt = Number.NEGATIVE_INFINITY;
    last = undefined;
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
      const shown = await shownPhotos(db);
      const expired = await shownPhotos(db, now() - KEPT_MS);
      const here = new Set(await db.photos.toCollection().primaryKeys());
      const compare = async (listed: Set<string>) => {
        const found = { toSend: [] as string[], toFetch: [] as string[], unused: [] as string[] };
        let isMissing = false;
        for (const id of new Set([...shown, ...here, ...expired])) {
          const isListed = listed.has(await name(id));
          if (!shown.has(id)) {
            if (isListed) found.unused.push(id);
          } else if (here.has(id) !== isListed) (isListed ? found.toFetch : found.toSend).push(id);
          else if (!isListed) isMissing = true;
        }
        const { toSend, toFetch, unused } = found;
        return { ...found, isInStep: !isMissing && ![toSend, toFetch, unused].some((l) => l[0]) };
      };
      if (last && now() - last.at < HOUR_MS && (await compare(last.listed)).isInStep) {
        return tell({ waiting, problem });
      }
      const listed = new Set(await remote.photoNames());
      last = { listed, at: now() };
      const { unused, ...found } = await compare(listed);
      const isSound = (id: string) => {
        const fault = faulty.get(id);
        if (fault) problem = fault;
        return !fault;
      };
      const toSend = found.toSend.filter(isSound);
      const toFetch = found.toFetch.filter(isSound);
      waiting = toSend.length + toFetch.length;
      tell({ waiting, problem });

      // Where a photo was deleted, that is known at once. A device that only sees that nothing shows
      // it leaves it for a while, because the picture may be nowhere else.
      for (const id of unused) {
        const isDeleted = ((await db.photos.get(id))?.deletedAt ?? null) !== null;
        if (!(isDeleted || expired.has(id)) || !(await isStillPaired())) continue;
        await remote.deletePhoto(await name(id));
        listed.delete(await name(id));
      }

      const send = async (id: string) => {
        const photo = await db.photos.get(id);
        if (!photo) return;
        // Another device kept the entry that this one deleted.
        const row = { ...photo, deletedAt: null };
        if (photo.deletedAt !== null) await restorePhotos(db, [row]);
        const called = await name(id);
        await remote.putPhoto(called, await closeBytes(called, pack(row)));
        listed.add(called);
      };
      const bring = async (id: string) => {
        const called = await name(id);
        const photo = unpack(await openBytes(called, await remote.getPhoto(called)));
        if (photo.id !== id) throw new Error('This is another photo');
        if (await isStillPaired()) await restorePhotos(db, [photo]);
      };
      const order = [...stuck];
      const work = [
        ...toSend.map((id) => ({ id, isOurs: true })),
        ...toFetch.map((id) => ({ id, isOurs: false })),
      ].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
      for (const { id, isOurs } of work) {
        if (!(await isStillPaired())) return;
        if (isOurs && now() - fullAt < HOUR_MS) {
          problem = 'full';
          continue;
        }
        try {
          await (isOurs ? send(id) : bring(id));
          stuck.delete(id);
          waiting -= 1;
        } catch (e) {
          if (isGeneral(e)) {
            // The latest to get stuck goes last.
            stuck.delete(id);
            stuck.add(id);
            throw e;
          }
          if (e instanceof RemoteError && e.problem === 'full') {
            fullAt = now();
            problem = 'full';
          } else if (!(e instanceof RemoteError && e.problem === 'not-there')) {
            // One that is not there has just been deleted, or its device sends it again.
            console.error(e);
            problem = e instanceof NewerVersionError ? 'update-needed' : 'failed';
            faulty.set(id, problem);
            waiting -= 1;
          }
        }
        tell({ waiting, problem });
      }
    } catch (e) {
      if (!isGeneral(e)) console.error(e);
      problem = isGeneral(e) ? 'unreachable' : 'failed';
    }
    tell({ waiting, problem });
  };
}
