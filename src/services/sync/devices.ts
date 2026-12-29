/**
 * Keeps this device in step with the others (docs/03-architecture.md §8). It takes in their changes
 * first, then sends its own. When another device was quicker, it starts again.
 */
import type { Repo } from '@/db/repo';
import { schemaVersion } from '@/db/schema';
import { NewerVersionError, readSynced, type SyncRecord } from '@/db/sync';
import { newCode } from './code';
import { type Lock, lockFor } from './lock';
import { type Change, RemoteError, type RemoteProblem, remoteAt } from './remote';

export type SyncProblem =
  | Exclude<RemoteProblem, 'not-there' | 'full'>
  | 'update-needed'
  /** The device that started it has not sent its plot yet. */
  | 'empty'
  | 'failed';

class EmptyError extends Error {
  override name = 'EmptyError';
}

export function problemOf(error: unknown): SyncProblem {
  if (error instanceof RemoteError) {
    // Only photos have these.
    const { problem } = error;
    return problem === 'not-there' || problem === 'full' ? 'failed' : problem;
  }
  if (error instanceof EmptyError) return 'empty';
  return error instanceof NewerVersionError ? 'update-needed' : 'failed';
}

/** What is in the encrypted part of a change. */
interface Content {
  table: string;
  version: number;
  row: unknown;
}

const MOST_CHANGES = 400;
const MOST_LETTERS = 1_200_000;
const MOST_ROUNDS = 6;

/** In loads that the service takes. */
function* loads<T extends { data: string }>(changes: T[]): Generator<T[]> {
  let load: T[] = [];
  let letters = 0;
  for (const change of changes) {
    if (
      load.length === MOST_CHANGES ||
      (load.length > 0 && letters + change.data.length > MOST_LETTERS)
    ) {
      yield load;
      load = [];
      letters = 0;
    }
    load.push(change);
    letters += change.data.length;
  }
  if (load.length > 0) yield load;
}

export interface DeviceOptions {
  repo: Repo;
  url: string;
  request?: typeof fetch;
  now?: () => number;
}

export function createDevice({ repo, url, request, now = Date.now }: DeviceOptions) {
  const locks = new Map<string, Promise<Lock>>();
  const connect = async (code: string) => {
    const known = locks.get(code) ?? lockFor(code);
    locks.set(code, known);
    const lock = await known;
    return { lock, remote: remoteAt(url, lock.token, request) };
  };
  type Connection = Awaited<ReturnType<typeof connect>>;

  async function read({ lock }: Connection, change: Change): Promise<SyncRecord> {
    const { table, version, row } = (await lock.open(change.name, change.data)) as Content;
    const record = readSynced(table, row, version);
    return { table: table as SyncRecord['table'], row: record, seq: change.seq };
  }

  /** Everything that has changed since, in one piece, so that no crop comes without its bed. */
  async function fetchAfter(connection: Connection, since: string) {
    // A record that changes meanwhile comes twice. The latest version is the one that counts.
    const latest = new Map<string, Change>();
    let cursor = since;
    for (;;) {
      const page = await connection.remote.changesAfter(cursor);
      for (const change of page.changes) latest.set(change.name, change);
      cursor = page.cursor;
      if (page.more) continue;
      const records = await Promise.all([...latest.values()].map((c) => read(connection, c)));
      return { records, cursor };
    }
  }

  /** Whether the service took them all. */
  async function send({ lock, remote }: Connection, records: SyncRecord[]): Promise<boolean> {
    const changes = await Promise.all(
      records.map(async (record) => {
        const name = await lock.nameOf(record.table, record.row.id);
        const content: Content = { table: record.table, version: schemaVersion, row: record.row };
        return { name, seq: record.seq, data: await lock.close(name, content), record };
      }),
    );
    let isAll = true;
    for (const load of loads(changes)) {
      await repo.sync.sending(load.map(({ record }) => record));
      const { taken } = await remote.send(load.map(({ name, seq, data }) => ({ name, seq, data })));
      const numbers = new Map(taken.map(({ name, seq }) => [name, seq]));
      const done = load.flatMap(({ name, record }) => {
        const seq = numbers.get(name);
        return seq === undefined ? [] : [{ ...record, seq }];
      });
      await repo.sync.shared(done);
      isAll &&= done.length === load.length;
    }
    return isAll;
  }

  /** Does nothing on a device that is not paired. */
  async function sync(): Promise<void> {
    const paired = await repo.getSetting('sync');
    if (!paired) return;
    const { code } = paired;
    const connection = await connect(code);
    // Sync may be turned off, or on again with another code, while this is waiting for an answer.
    const remember = async (change: { cursor?: string; lastSyncedAt?: number }) => {
      const latest = await repo.getSetting('sync');
      if (latest?.code !== code) return false;
      await repo.setSetting('sync', { ...latest, ...change });
      return true;
    };
    let since = paired.cursor;
    for (let round = 0; round < MOST_ROUNDS; round++) {
      const { records, cursor } = await fetchAfter(connection, since);
      if ((await repo.getSetting('sync'))?.code !== code) return;
      await repo.sync.receive(records);
      if (cursor !== since && !(await remember({ cursor }))) return;
      since = cursor;
      const changes = await repo.sync.pending();
      if (await send(connection, changes)) {
        await remember({ lastSyncedAt: now() });
        return;
      }
    }
    throw new Error('The other devices were quicker each time');
  }

  /** The first device: its records are the ones that the others get. Gives back the code. */
  async function start(): Promise<string> {
    const code = newCode();
    const { remote } = await connect(code);
    await remote.claim();
    await repo.sync.forget();
    await repo.setSetting('sync', { code, cursor: '', lastSyncedAt: null });
    return code;
  }

  /**
   * Another device: it becomes a copy of the ones that have the code. Its own records go, unless the
   * owner thinks better of it while the others' are on their way. Gives back whether it was done.
   */
  async function join(code: string, signal?: AbortSignal): Promise<boolean> {
    const connection = await connect(code);
    const { records, cursor } = await fetchAfter(connection, '');
    if (!records.some(({ table, row }) => table === 'plots' && row.deletedAt === null)) {
      throw new EmptyError();
    }
    if (signal?.aborted) return false;
    await repo.sync.adopt(records);
    await repo.setSetting('sync', { code, cursor, lastSyncedAt: now() });
    return true;
  }

  /** This device goes on by itself, and the others stay in step. */
  async function leave(): Promise<void> {
    await repo.setSetting('sync', null);
    await repo.sync.forget();
  }

  /** Also deletes what the service has, so the other devices go on by themselves too. */
  async function end(): Promise<void> {
    const paired = await repo.getSetting('sync');
    if (paired) {
      const { remote } = await connect(paired.code);
      await remote.remove().catch((e) => {
        if (problemOf(e) !== 'unknown-code') throw e;
      });
    }
    await leave();
  }

  return { sync, start, join, leave, end };
}
export type SyncDevice = ReturnType<typeof createDevice>;
