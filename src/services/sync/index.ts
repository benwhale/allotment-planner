/**
 * Sync between the owner's devices: when it happens, and how it is going. The work itself is in
 * `devices.ts`. A device that is not paired never asks the service for anything.
 */
import { Dexie } from 'dexie';
import { create } from 'zustand';
import { db, repo } from '@/db';
import { syncedTables } from '@/db/sync';
import { isDemoHost, isPreviewBuild } from '@/env';
import { createDevice, problemOf, type SyncProblem } from './devices';
import { createPhotoSync, type PhotoState } from './photos';

export { readCode } from './code';
export { problemOf, type SyncProblem } from './devices';
export type { PhotoProblem } from './photos';

/** A Pages project, because the address of a plain Worker has the name of the account in it. */
const SERVICE = 'https://allotment-planner-sync.pages.dev';

/** Previews hold made-up plots, and share an origin with other pages. */
export const canSync = !isPreviewBuild && !isDemoHost(globalThis.location?.hostname ?? '');

interface SyncState {
  isBusy: boolean;
  /** What went wrong the last time. */
  problem: SyncProblem | null;
}
export const useSyncState = create<SyncState>(() => ({ isBusy: false, problem: null }));

const device = createDevice({ repo, url: SERVICE });

export const usePhotoState = create<PhotoState>(() => ({ waiting: 0, problem: null }));
const syncPhotos = createPhotoSync({ db, repo, url: SERVICE });

let arePhotosOnTheirWay = false;
let arePhotosAskedAgain = false;

/** Not waited for, and with a lock of its own, so that the records go on meanwhile. */
async function bringPhotos(): Promise<void> {
  arePhotosAskedAgain = true;
  if (arePhotosOnTheirWay) return;
  arePhotosOnTheirWay = true;
  try {
    while (arePhotosAskedAgain) {
      arePhotosAskedAgain = false;
      await inTurn(() => syncPhotos((state) => usePhotoState.setState(state)), 'photos');
    }
  } catch (e) {
    console.error(e);
  } finally {
    arePhotosOnTheirWay = false;
  }
}

/** One at a time, in all windows of the app together. */
function inTurn<T>(work: () => Promise<T>, what = 'sync'): Promise<T> {
  const locks = globalThis.navigator?.locks;
  return locks ? (locks.request(`${db.name}-${what}`, work) as Promise<T>) : work();
}

let current: Promise<void> | undefined;
let isAskedAgain = false;

/** Brings this device in step now. When it is at it already, it does so once more after that. */
export function syncNow(): Promise<void> {
  if (current) {
    isAskedAgain = true;
    return current;
  }
  useSyncState.setState({ isBusy: true });
  current = (async () => {
    do {
      isAskedAgain = false;
      try {
        if (!(await repo.getSetting('sync'))) return;
        await inTurn(device.sync);
        useSyncState.setState({ problem: null });
        void bringPhotos();
      } catch (e) {
        const problem = problemOf(e);
        if (problem === 'failed') console.error(e);
        useSyncState.setState({ problem });
      }
    } while (isAskedAgain);
  })().finally(() => {
    current = undefined;
    useSyncState.setState({ isBusy: false });
  });
  return current;
}

/** Turns sync on here, with this device's records as the ones to start from. */
export async function startSync(): Promise<void> {
  await inTurn(device.start);
  await syncNow();
}

/** Makes this device a copy of the one that gave the code. False when it was called off in time. */
export async function joinSync(code: string, signal: AbortSignal): Promise<boolean> {
  const isDone = await inTurn(() => device.join(code, signal));
  if (isDone) useSyncState.setState({ problem: null });
  return isDone;
}

/** Turns sync off, here or on all devices. Each keeps the records that it has. */
export async function stopSync(where: 'here' | 'everywhere'): Promise<void> {
  await inTurn(where === 'here' ? device.leave : device.end);
  useSyncState.setState({ problem: null });
  usePhotoState.setState({ waiting: 0, problem: null });
}

/** Long enough to take what is done in one go along in one go. */
const AFTER_CHANGE_MS = 3000;
/** For changes that another device makes while this one is being looked at. */
const EVERY_MS = 60_000;

/** From now on this device stays in step by itself, for as long as the app is open. */
export function keepInStep(): void {
  if (!canSync) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const parts = syncedTables.map((table) => `idb://${db.name}/${table}/`);
  Dexie.on('storagemutated', (changes) => {
    if (!Object.keys(changes).some((key) => parts.some((part) => key.startsWith(part)))) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void syncNow();
    }, AFTER_CHANGE_MS);
  });
  const whenSeen = () => {
    if (document.visibilityState === 'visible') void syncNow();
  };
  document.addEventListener('visibilitychange', () => {
    // A phone stops the app soon after it is put away, so what was just done goes out first.
    if (document.visibilityState === 'hidden' && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      void syncNow();
    } else whenSeen();
  });
  window.addEventListener('online', whenSeen);
  setInterval(whenSeen, EVERY_MS);
  void syncNow();
}
