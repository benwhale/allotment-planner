// @vitest-environment node
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Photo } from '@/domain/types';
import { aPlot, testDb } from '@/test/db';
import { handle, MOST_BYTES } from '../../../server/service';
import { memoryBucket, memoryDatabase } from '../../../server/sqlite';
import { createDevice } from './devices';
import { createPhotoSync, type PhotoState } from './photos';

const url = 'https://sync.example';
const bytes = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const aPhoto = (text: string) => ({ jpeg: bytes(text), width: 4, height: 3, takenAt: 0 });

/** Two paired devices. `line.fail` decides which requests get lost on the way. */
async function paired() {
  const env = { DB: memoryDatabase(), PHOTOS: memoryBucket(), ORIGINS: '' };
  const line = { fail: (_method: string, _path: string) => false };
  const asked: string[] = [];
  const request: typeof fetch = async (input, init) => {
    const [method, path] = [init?.method ?? 'GET', String(input).slice(url.length + 4)];
    asked.push(`${method} ${path.replace(/\/.*/, '/…')}`);
    if (line.fail(method, path)) throw new TypeError('offline');
    return handle(new Request(input, init), env);
  };
  const device = () => {
    const { db, repo, clock } = testDb();
    const records = createDevice({ repo, url, request, now: () => clock.now });
    const photos = createPhotoSync({ db, repo, url, request, now: () => clock.now });
    const state: { last: PhotoState } = { last: { waiting: 0, problem: null } };
    const bring = async () => {
      await records.sync();
      await photos((s) => {
        state.last = s;
      });
      return state.last;
    };
    const has = async () =>
      (await db.photos.toArray()).map((p) => new TextDecoder().decode(p.jpeg)).sort();
    return { db, repo, clock, ...records, bring, has };
  };
  const [phone, pc] = [device(), device()];
  await phone.repo.add('plots', aPlot());
  const code = await phone.start();
  await phone.sync();
  await pc.join(code);
  const tick = () => {
    phone.clock.now += 10_000;
    pc.clock.now += 10_000;
  };
  tick();
  /** An entry with these photos, made in one go as the journal does it. */
  const note = async ({ repo }: typeof phone, ...texts: string[]) => {
    const { result } = await repo.transaction('Note', async (tx) => {
      const photoIds: string[] = [];
      for (const t of texts) photoIds.push((await tx.add('photos', aPhoto(t))).id);
      return tx.add('notes', { date: '2027-07-01', text: 'A note', photoIds });
    });
    return result;
  };
  const drop = ({ repo }: typeof phone, { id, photoIds }: { id: string; photoIds?: string[] }) =>
    repo.transaction('Delete', async (tx) => {
      for (const photo of photoIds ?? []) await tx.remove('photos', photo);
      await tx.remove('notes', id);
    });
  return { env, line, asked, phone, pc, tick, note, drop };
}
const fine = { waiting: 0, problem: null };

afterEach(() => vi.restoreAllMocks());

describe('photos', () => {
  it('get to the other device whole, and the service can read nothing of them', async () => {
    const { env, phone, pc, note } = await paired();
    const { photoIds } = await note(phone, 'a red tomato', 'a green one');
    expect(await phone.bring()).toEqual(fine);
    expect(await pc.bring()).toEqual(fine);
    const id = photoIds?.[0] ?? '';
    const [mine, theirs] = [await phone.db.photos.get(id), await pc.db.photos.get(id)];
    expect(theirs).toEqual(mine as Photo);
    expect(env.PHOTOS.files.size).toBe(2);
    for (const [key, data] of env.PHOTOS.files) {
      expect(new TextDecoder().decode(data)).not.toMatch(/tomato|width|takenAt/);
      expect(key).not.toContain(id);
    }
  });

  it('are sent once and fetched once', async () => {
    const { asked, phone, pc, note } = await paired();
    await note(phone, 'one');
    for (const device of [phone, pc, phone, pc]) await device.bring();
    expect(asked.filter((a) => a === 'PUT photos/…')).toHaveLength(1);
    expect(asked.filter((a) => a === 'GET photos/…')).toHaveLength(1);
  });

  it('go on where they stopped when the signal drops, both ways', async () => {
    const { line, asked, phone, pc, note } = await paired();
    await note(phone, '1', '2', '3');
    let count = 0;
    line.fail = (method, path) => path.startsWith('photos/') && method === 'PUT' && ++count === 2;
    expect(await phone.bring()).toEqual({ waiting: 2, problem: 'unreachable' });
    expect(await phone.bring()).toEqual(fine);
    expect(asked.filter((a) => a === 'PUT photos/…')).toHaveLength(4);
    count = 0;
    line.fail = (method, path) => path.startsWith('photos/') && method === 'GET' && ++count === 3;
    expect(await pc.bring()).toEqual({ waiting: 1, problem: 'unreachable' });
    expect(await pc.has()).toHaveLength(2);
    expect(await pc.bring()).toEqual(fine);
    expect(await pc.has()).toEqual(['1', '2', '3']);
  });

  it('never hold up the records, whatever is wrong with them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { env, phone, pc, note } = await paired();
    const down = () => Promise.reject(new Error('down'));
    Object.assign(env.PHOTOS, { get: down, put: down, delete: down, list: down });
    await note(phone, 'one');
    expect(await phone.bring()).toEqual({ waiting: 1, problem: 'unreachable' });
    await pc.bring();
    expect(await pc.db.notes.count()).toBe(1);
    expect((await pc.repo.getSetting('sync'))?.lastSyncedAt).toBe(pc.clock.now);
  });

  it('that are damaged are left out, not tried each minute, and do not stop the others', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { env, asked, phone, pc, note } = await paired();
    await note(phone, 'one', 'two', 'three');
    await phone.bring();
    const [key = ''] = env.PHOTOS.files.keys();
    env.PHOTOS.files.set(key, bytes('nonsense that is long enough'));
    for (let i = 0; i < 2; i++) {
      expect(await pc.bring()).toEqual({ waiting: 0, problem: 'failed' });
    }
    expect(await pc.has()).toHaveLength(2);
    expect(asked.filter((a) => a === 'GET photos/…')).toHaveLength(3);
  });

  it('that do not fit stay where they are, and the others still come in', async () => {
    const { env, asked, phone, pc, note } = await paired();
    await note(pc, 'theirs');
    await pc.bring();
    await env.DB.prepare('UPDATE photo_totals SET bytes = ?').bind(MOST_BYTES).all();
    await note(phone, 'mine');
    expect(await phone.bring()).toEqual({ waiting: 1, problem: 'full' });
    expect(await phone.has()).toEqual(['mine', 'theirs']);
    // Not sent in vain each minute, but again when there may be room.
    const puts = () => asked.filter((a) => a === 'PUT photos/…').length;
    const before = puts();
    expect(await phone.bring()).toEqual({ waiting: 1, problem: 'full' });
    expect(puts()).toBe(before);
    await env.DB.prepare('UPDATE photo_totals SET bytes = 0').bind().all();
    phone.clock.now += 3_600_000;
    expect(await phone.bring()).toEqual(fine);
  });

  it('that get stuck do not keep the others waiting', async () => {
    const { env, line, phone, pc, note } = await paired();
    await note(pc, 'theirs');
    await pc.bring();
    await note(phone, '1', '2');
    let stuck = '';
    line.fail = (method, path) => {
      if (method === 'PUT' && path.startsWith('photos/')) stuck ||= path;
      return path === stuck;
    };
    await phone.bring();
    expect(await phone.bring()).toEqual({ waiting: 1, problem: 'unreachable' });
    expect(await phone.has()).toEqual(['1', '2', 'theirs']);
    // Another one gets stuck once, and does not wait for the first for ever.
    await note(phone, '3');
    const isStuck = line.fail;
    line.fail = (method, path) => method === 'PUT' || isStuck(method, path);
    await phone.bring();
    line.fail = isStuck;
    for (let i = 0; i < 2; i++) await phone.bring();
    expect(env.PHOTOS.files.size).toBe(3);
  });

  it('are not asked about while everything is in step', async () => {
    const { asked, phone, note } = await paired();
    await note(phone, 'one');
    await phone.bring();
    const lists = () => asked.filter((a) => a === 'GET photos').length;
    const before = lists();
    await phone.bring();
    expect(lists()).toBe(before);
    phone.clock.now += 3_600_000;
    await phone.bring();
    expect(lists()).toBe(before + 1);
  });

  it('go after a month when their entry was deleted by a device without the picture', async () => {
    const { env, phone, pc, tick, note, drop } = await paired();
    const entry = await note(phone, 'one');
    await phone.bring();
    await pc.sync();
    await drop(pc, { id: entry.id });
    tick();
    for (const device of [pc, phone]) await device.bring();
    expect(env.PHOTOS.files.size).toBe(1);
    phone.clock.now += 31 * 86_400_000;
    await phone.bring();
    expect(env.PHOTOS.files.size).toBe(0);
  });

  it('go from the service with their entry, and come back when that is undone', async () => {
    const { env, phone, pc, tick, note, drop } = await paired();
    const entry = await note(phone, 'one');
    await phone.bring();
    const { historyId } = await drop(phone, entry);
    tick();
    await phone.bring();
    expect(env.PHOTOS.files.size).toBe(0);
    await pc.bring();
    expect(await pc.has()).toEqual([]);
    await phone.repo.undo({ historyId: historyId as number });
    tick();
    await phone.bring();
    await pc.bring();
    expect(await pc.has()).toEqual(['one']);
  });

  it('are sent again when another device kept the entry that this one deleted', async () => {
    const { env, phone, pc, tick, note, drop } = await paired();
    const entry = await note(phone, 'one');
    await phone.bring();
    // The computer has the note, but was off before it had the picture.
    await pc.sync();
    await drop(phone, entry);
    await phone.bring();
    expect(env.PHOTOS.files.size).toBe(0);
    tick();
    await pc.repo.update('notes', entry.id, { text: 'Kept' });
    await pc.bring();
    await phone.bring();
    await pc.bring();
    expect((await phone.db.notes.get(entry.id))?.deletedAt).toBeNull();
    expect(await pc.has()).toEqual(['one']);
    expect((await phone.db.photos.get(entry.photoIds?.[0] ?? ''))?.deletedAt).toBeNull();
  });

  it('of a device that does not know their entry yet are not deleted by it', async () => {
    const { env, phone, pc, note } = await paired();
    // Photos of its own from before it was paired, which nothing shows.
    await pc.repo.add('photos', aPhoto('old'));
    await note(phone, 'one');
    await phone.bring();
    await pc.bring();
    expect(env.PHOTOS.files.size).toBe(1);
    expect(await pc.has()).toEqual(['old', 'one']);
  });

  it('stop when sync is turned off while they are on their way', async () => {
    const { line, phone, note, env } = await paired();
    await note(phone, '1', '2', '3');
    let isLeaving = false;
    line.fail = (method, path) => {
      if (method === 'PUT' && path.startsWith('photos/') && !isLeaving) {
        isLeaving = true;
        void phone.repo.setSetting('sync', null);
      }
      return false;
    };
    await phone.bring();
    await phone.bring();
    expect(env.PHOTOS.files.size).toBeLessThan(3);
  });
});
