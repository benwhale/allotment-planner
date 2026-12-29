import { describe, expect, it } from 'vitest';
import { handle, LARGEST_PHOTO, MOST_BYTES, PAGE } from './service';
import { memoryBucket, memoryDatabase } from './sqlite';

const PAGES = 'https://pages.example';
const ours = 'a'.repeat(43);
const theirs = 'b'.repeat(43);
const nameOf = (n: number) => `${n}`.padStart(43, '0');

function aService() {
  const env = { DB: memoryDatabase(), PHOTOS: memoryBucket(), ORIGINS: PAGES };
  const ask = async (method: string, path: string, body?: unknown, token: string | null = ours) => {
    const response = await handle(
      new Request(`https://sync.example/v1/${path}`, {
        method,
        headers: { origin: PAGES, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
      env,
    );
    return { status: response.status, body: await response.json() };
  };
  const send = async (...changes: { name: string; seq: number; data: string }[]) =>
    (await ask('POST', 'changes', { changes })).body.taken;
  const read = async (after = '') => (await ask('GET', `changes?after=${after}`)).body;
  /** The status, and what came back when that is a photo. */
  const photo = async (method: string, n: number, data?: ArrayBuffer, token = ours) => {
    const response = await handle(
      new Request(`https://sync.example/v1/photos/${nameOf(n)}`, {
        method,
        headers: { authorization: `Bearer ${token}` },
        ...(data ? { body: data } : {}),
      }),
      env,
    );
    const isPhoto = method === 'GET' && response.ok;
    return isPhoto ? new TextDecoder().decode(await response.arrayBuffer()) : response.status;
  };
  return { env, ask, send, read, photo };
}

describe('the sync service', () => {
  it('belongs to the first who takes it into use', async () => {
    const { ask, send } = aService();
    expect((await ask('GET', 'changes')).status).toBe(401);
    // Somebody who never came back.
    expect((await ask('PUT', 'space', undefined, 'c'.repeat(43))).status).toBe(200);
    expect((await ask('PUT', 'space')).status).toBe(200);
    await send({ name: nameOf(1), seq: 0, data: 'one' });
    expect((await ask('PUT', 'space')).status).toBe(200);
    expect((await ask('PUT', 'space', undefined, theirs)).status).toBe(409);
    for (const token of [theirs, null, 'short']) {
      expect((await ask('GET', 'changes', undefined, token)).status).toBe(401);
      expect((await ask('POST', 'changes', { changes: [] }, token)).status).toBe(401);
      expect((await ask('DELETE', 'space', undefined, token)).status).toBe(401);
    }
  });

  it('takes a change to the latest version, and refuses the others', async () => {
    const { ask, send, read } = aService();
    await ask('PUT', 'space');
    const [a, b] = [nameOf(1), nameOf(2)];
    expect(await send({ name: a, seq: 0, data: 'one' })).toEqual([{ name: a, seq: 1 }]);
    // Somebody who has not seen it yet, along with something new.
    expect(
      await send({ name: a, seq: 0, data: 'other' }, { name: b, seq: 0, data: 'new' }),
    ).toEqual([{ name: b, seq: 2 }]);
    expect(await send({ name: a, seq: 1, data: 'two' })).toEqual([{ name: a, seq: 3 }]);
    expect(await send({ name: a, seq: 1, data: 'late' })).toEqual([]);
    // A version that never was.
    expect(await send({ name: nameOf(3), seq: 7, data: 'x' })).toEqual([]);
    expect((await read()).changes).toEqual([
      { name: b, seq: 2, data: 'new' },
      { name: a, seq: 3, data: 'two' },
    ]);
  });

  it('gives what came after the cursor, and nothing twice', async () => {
    const { ask, send, read } = aService();
    await ask('PUT', 'space');
    await send({ name: nameOf(1), seq: 0, data: 'one' });
    const { cursor } = await read();
    expect(await read(cursor)).toEqual({ changes: [], cursor, more: false });
    await send({ name: nameOf(2), seq: 0, data: 'two' });
    expect((await read(cursor)).changes).toEqual([{ name: nameOf(2), seq: 2, data: 'two' }]);
  });

  it('goes on with the next page in the middle of a load', async () => {
    const { ask, send, read } = aService();
    await ask('PUT', 'space');
    const load = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ name: nameOf(from + i), seq: 0, data: 'x' }));
    await send(...load(0, 300));
    await send(...load(300, PAGE));
    const first = await read();
    const second = await read(first.cursor);
    expect([first.more, second.more]).toEqual([true, false]);
    const names = [...first.changes, ...second.changes].map((c: { name: string }) => c.name);
    expect(names).toEqual(load(0, 300 + PAGE).map((c) => c.name));
  });

  it('refuses what is not a list of changes', async () => {
    const { ask } = aService();
    await ask('PUT', 'space');
    const good = { name: nameOf(1), seq: 0, data: 'x' };
    const bad: unknown[] = [
      null,
      { changes: 'x' },
      { changes: [{ ...good, name: 'plots:1' }] },
      { changes: [{ ...good, seq: -1 }] },
      { changes: [{ ...good, data: 5 }] },
      { changes: Array(PAGE + 1).fill(good) },
    ];
    for (const body of bad) expect((await ask('POST', 'changes', body)).status).toBe(400);
    const big = { changes: [{ ...good, data: 'x'.repeat(1_900_000) }] };
    expect((await ask('POST', 'changes', big)).status).toBe(413);
  });

  it('deletes everything, after which it can be taken into use again', async () => {
    const { ask, send, read } = aService();
    await ask('PUT', 'space');
    await send({ name: nameOf(1), seq: 0, data: 'one' });
    expect((await ask('DELETE', 'space')).status).toBe(200);
    expect((await ask('GET', 'changes')).status).toBe(401);
    expect((await ask('PUT', 'space')).status).toBe(200);
    expect((await read()).changes).toEqual([]);
  });

  it('keeps photos, gives them back and forgets them', async () => {
    const { env, ask, photo } = aService();
    const data = new TextEncoder().encode('a picture').buffer;
    expect(await photo('PUT', 1, data)).toBe(401);
    await ask('PUT', 'space');
    expect(await photo('GET', 1)).toBe(404);
    expect(await photo('PUT', 1, data)).toBe(200);
    expect(await photo('GET', 1)).toBe('a picture');
    expect((await ask('GET', 'photos')).body).toEqual({ names: [nameOf(1)] });
    for (const method of ['GET', 'PUT', 'DELETE']) {
      expect(await photo(method, 1, method === 'PUT' ? data : undefined, theirs)).toBe(401);
    }
    expect(await photo('DELETE', 1)).toBe(200);
    expect(await photo('GET', 1)).toBe(404);
    expect((await ask('GET', 'photos')).body).toEqual({ names: [] });
    expect(env.PHOTOS.files.size).toBe(0);
  });

  it('takes no photo that is too large, or that would no longer be free to keep', async () => {
    const { env, ask, photo } = aService();
    await ask('PUT', 'space');
    expect(await photo('PUT', 1, new ArrayBuffer(LARGEST_PHOTO + 1))).toBe(413);
    await env.DB.prepare('INSERT INTO photo_totals (space, bytes) VALUES (?, ?)')
      .bind('x', MOST_BYTES - 5)
      .all();
    expect(await photo('PUT', 1, new ArrayBuffer(6))).toBe(507);
    expect(await photo('PUT', 1, new ArrayBuffer(5))).toBe(200);
    // The same one again takes no room, and one that goes makes some.
    expect(await photo('PUT', 1, new ArrayBuffer(5))).toBe(200);
    expect(await photo('PUT', 2, new ArrayBuffer(5))).toBe(507);
    for (let i = 0; i < 2; i++) expect(await photo('DELETE', 1)).toBe(200);
    expect(await photo('PUT', 2, new ArrayBuffer(6))).toBe(507);
    expect(await photo('PUT', 2, new ArrayBuffer(5))).toBe(200);
  });

  it('asks again for a photo that has gone from the bucket', async () => {
    const { env, ask, photo } = aService();
    await ask('PUT', 'space');
    await photo('PUT', 1, new ArrayBuffer(5));
    env.PHOTOS.files.clear();
    expect(await photo('GET', 1)).toBe(404);
    expect((await ask('GET', 'photos')).body).toEqual({ names: [] });
  });

  it('keeps no photo that comes in while everything is being deleted', async () => {
    const { env, ask, photo } = aService();
    await ask('PUT', 'space');
    const { put } = env.PHOTOS;
    env.PHOTOS.put = async (key, value) => {
      await ask('DELETE', 'space');
      return put(key, value);
    };
    await photo('PUT', 1, new ArrayBuffer(5));
    expect(env.PHOTOS.files.size).toBe(0);
  });

  it('does not list a photo that did not get into the bucket, so that it is sent again', async () => {
    const { env, ask, photo } = aService();
    await ask('PUT', 'space');
    const { put } = env.PHOTOS;
    env.PHOTOS.put = () => Promise.reject(new Error('down'));
    expect(await photo('PUT', 1, new ArrayBuffer(5))).toBe(500);
    expect((await ask('GET', 'photos')).body).toEqual({ names: [] });
    env.PHOTOS.put = put;
    expect(await photo('PUT', 1, new ArrayBuffer(5))).toBe(200);
  });

  it('goes on with the records when the bucket is out of order', async () => {
    const { env, ask, send, read } = aService();
    const down = () => Promise.reject(new Error('down'));
    Object.assign(env.PHOTOS, { get: down, put: down, delete: down, list: down });
    expect((await ask('PUT', 'space')).status).toBe(200);
    await send({ name: nameOf(1), seq: 0, data: 'one' });
    expect((await read()).changes).toHaveLength(1);
  });

  it('deletes the photos with everything else, and those of a space that was reset', async () => {
    const { env, ask, send, photo } = aService();
    await env.PHOTOS.put('old/photo', new ArrayBuffer(1));
    await ask('PUT', 'space');
    expect(env.PHOTOS.files.size).toBe(0);
    await send({ name: nameOf(1), seq: 0, data: 'one' });
    for (let n = 0; n < 3; n++) await photo('PUT', n, new ArrayBuffer(5));
    await ask('PUT', 'space');
    expect(env.PHOTOS.files.size).toBe(3);
    await ask('DELETE', 'space');
    expect(env.PHOTOS.files.size).toBe(0);
  });

  it('lets only our own pages call it', async () => {
    const { env } = aService();
    const allowed = async (origin: string) => {
      const request = new Request('https://sync.example/v1/changes', {
        method: 'OPTIONS',
        headers: { origin },
      });
      return (await handle(request, env)).headers.get('access-control-allow-origin');
    };
    expect(await allowed(PAGES)).toBe(PAGES);
    expect(await allowed('https://elsewhere.example')).toBeNull();
  });
});
