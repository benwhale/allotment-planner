// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { handle, PAGE } from './service';
import { memoryDatabase } from './sqlite';

const PAGES = 'https://pages.example';
const ours = 'a'.repeat(43);
const theirs = 'b'.repeat(43);
const nameOf = (n: number) => `${n}`.padStart(43, '0');

function aService() {
  const env = { DB: memoryDatabase(), ORIGINS: PAGES };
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
  return { env, ask, send, read };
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
