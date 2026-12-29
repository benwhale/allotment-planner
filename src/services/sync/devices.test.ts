// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { exportBackup, readBackup } from '@/db/export';
import { recordTables } from '@/db/schema';
import { aBed, aPlot, testDb } from '@/test/db';
import { handle } from '../../../server/service';
import { memoryBucket, memoryDatabase } from '../../../server/sqlite';
import { newCode, readCode } from './code';
import { createDevice, problemOf } from './devices';
import { lockFor } from './lock';

const URL_ = 'https://sync.example';

function aService() {
  const env = { DB: memoryDatabase(), PHOTOS: memoryBucket(), ORIGINS: '' };
  const sent: string[] = [];
  const line = { isUp: true, losesAnswer: false, beforeSending: async () => {} };
  const request: typeof fetch = async (input, init) => {
    if (!line.isUp) throw new TypeError('offline');
    if (init?.method === 'POST') await line.beforeSending();
    if (init?.body) sent.push(String(init.body));
    const answer = await handle(new Request(input, init), env);
    if (line.losesAnswer && init?.method === 'POST') {
      line.losesAnswer = false;
      throw new TypeError('lost');
    }
    return answer;
  };
  const device = () => {
    const { db, repo, clock } = testDb();
    return { db, repo, clock, ...createDevice({ repo, url: URL_, request, now: () => clock.now }) };
  };
  return { line, sent, device };
}
type Device = ReturnType<ReturnType<typeof aService>['device']>;

async function contents({ db }: Device) {
  const all: Record<string, unknown[]> = {};
  for (const table of recordTables) all[table] = await db.table(table).orderBy('id').toArray();
  return all;
}

async function paired() {
  const service = aService();
  const [phone, pc] = [service.device(), service.device()];
  const { result: plot } = await phone.repo.add('plots', aPlot());
  const { result: bed } = await phone.repo.add('beds', aBed(plot.id));
  const code = await phone.start();
  await phone.sync();
  await pc.join(code);
  const tick = (ms = 10_000) => {
    phone.clock.now += ms;
    pc.clock.now += ms;
  };
  tick();
  return { ...service, phone, pc, plot, bed, code, tick };
}
const problem = (work: Promise<unknown>) => work.then(() => 'none', problemOf);

describe('a pairing code', () => {
  it('is read however it was typed', () => {
    const code = newCode();
    expect(code).toMatch(/^(\w{5}-){4}\w{5}$/);
    expect(readCode(code)).toBe(code);
    const typed = ` ${code.toLowerCase().replace(/-/g, ' ').replace(/0/g, 'o').replace(/1/g, 'l')}`;
    expect(readCode(typed)).toBe(code);
  });

  it('is refused with any letter wrong, missing or in the place of its neighbour', () => {
    const code = newCode().replace(/-/g, '');
    for (const [i, right] of [...code].entries()) {
      for (const letter of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') {
        if (letter === right) continue;
        expect(readCode(code.slice(0, i) + letter + code.slice(i + 1))).toBeNull();
      }
      const next = code[i + 1];
      if (next && next !== right) {
        expect(readCode(code.slice(0, i) + next + right + code.slice(i + 2))).toBeNull();
      }
    }
    expect(readCode(code.slice(1))).toBeNull();
    expect(readCode('')).toBeNull();
  });
});

describe('the lock', () => {
  it('opens only with the same code, for the same name', async () => {
    const code = newCode();
    const [mine, same, other] = await Promise.all([
      lockFor(code),
      lockFor(code),
      lockFor(newCode()),
    ]);
    const name = await mine.nameOf('beds', '1');
    expect(await same.nameOf('beds', '1')).toBe(name);
    expect(await other.nameOf('beds', '1')).not.toBe(name);
    expect(same.token).toBe(mine.token);
    expect(other.token).not.toBe(mine.token);
    const data = await mine.close(name, { text: 'Café' });
    expect(await same.open(name, data)).toEqual({ text: 'Café' });
    await expect(other.open(name, data)).rejects.toThrow();
    await expect(mine.open(await mine.nameOf('beds', '2'), data)).rejects.toThrow();
  });
});

describe('two devices and the service', () => {
  it('hold the same after both changed things without signal', async () => {
    const { phone, pc, bed, line } = await paired();
    expect(await contents(pc)).toEqual(await contents(phone));
    line.isUp = false;
    await phone.repo.update('beds', bed.id, { name: 'From the phone' });
    await pc.repo.add('notes', { date: '2027-04-10', text: 'From the PC', bedId: bed.id });
    expect(await problem(phone.sync())).toBe('unreachable');
    line.isUp = true;
    await phone.sync();
    await pc.sync();
    await phone.sync();
    expect(await contents(pc)).toEqual(await contents(phone));
    expect((await pc.db.beds.get(bed.id))?.name).toBe('From the phone');
    expect(await phone.db.notes.count()).toBe(1);
    expect((await phone.repo.getSetting('sync'))?.lastSyncedAt).not.toBeNull();
  });

  it('try again when the other was quicker', async () => {
    const { phone, pc, bed, line } = await paired();
    await phone.repo.update('beds', bed.id, { name: 'Phone' });
    await pc.repo.update('beds', bed.id, { notes: 'PC' });
    let isFirst = true;
    line.beforeSending = async () => {
      if (!isFirst) return;
      isFirst = false;
      await pc.sync();
    };
    await phone.sync();
    await pc.sync();
    expect(await contents(pc)).toEqual(await contents(phone));
    expect(await pc.db.beds.get(bed.id)).toMatchObject({ name: 'Phone', notes: 'PC' });
  });

  it('keep an undo when the answer to what it undoes got lost', async () => {
    const { phone, pc, bed, line, tick } = await paired();
    const { historyId } = await phone.repo.remove('beds', bed.id);
    line.losesAnswer = true;
    expect(await problem(phone.sync())).toBe('unreachable');
    tick();
    await phone.repo.undo({ historyId: historyId ?? 0 });
    await phone.sync();
    await pc.sync();
    expect((await phone.db.beds.get(bed.id))?.deletedAt).toBeNull();
    expect(await contents(pc)).toEqual(await contents(phone));
  });

  it('do not take their own change for a clash when the answer got lost', async () => {
    const { phone, bed, line, tick } = await paired();
    for (const name of ['Oops', 'Bed 1']) {
      await phone.repo.update('beds', bed.id, { name });
      line.losesAnswer = name === 'Oops';
      await phone.sync().catch(() => undefined);
      tick();
    }
    const { result: added } = await phone.repo.add('beds', aBed(bed.plotId, { name: 'New' }));
    line.losesAnswer = true;
    await phone.sync().catch(() => undefined);
    tick();
    await phone.repo.update('beds', added.id, { name: 'Newer' });
    await phone.sync();
    expect((await phone.db.beds.get(bed.id))?.name).toBe('Bed 1');
    expect((await phone.db.beds.get(added.id))?.name).toBe('Newer');
    expect(await phone.db.syncClashes.count()).toBe(0);
    expect(await phone.repo.sync.pending()).toEqual([]);
  });

  it('do not bring back what a restored backup removed, though the first answer got lost', async () => {
    const { phone, plot, line, tick } = await paired();
    await phone.end();
    const backup = readBackup(JSON.stringify(await exportBackup(phone.db, phone.clock.now)));
    const { result: extra } = await phone.repo.add('beds', aBed(plot.id, { name: 'Extra' }));
    await phone.start();
    line.losesAnswer = true;
    await phone.sync().catch(() => undefined);
    tick();
    await phone.repo.importBackup(backup, 'replace');
    await phone.sync();
    expect((await phone.db.beds.get(extra.id))?.deletedAt).not.toBeNull();
  });

  it('leave a device alone when its owner calls off joining', async () => {
    const { device, code } = await paired();
    const other = device();
    await other.repo.add('plots', aPlot());
    const before = await contents(other);
    const asked = new AbortController();
    const joining = other.join(code, asked.signal);
    asked.abort();
    expect(await joining).toBe(false);
    expect(await contents(other)).toEqual(before);
    expect(await other.repo.getSetting('sync')).toBeNull();
  });

  it('send nothing that can be read', async () => {
    const { phone, sent, bed, plot, code } = await paired();
    await phone.repo.add('notes', { date: '2027-04-10', text: 'Secret note', bedId: bed.id });
    await phone.sync();
    const all = sent.join();
    expect(all.length).toBeGreaterThan(500);
    for (const word of ['Secret', 'notes', 'beds', bed.id, plot.id, code]) {
      expect(all).not.toContain(word);
    }
  });

  it('send more than fits in one load', async () => {
    const { phone, pc, bed } = await paired();
    await phone.repo.transaction('Many', async (tx) => {
      for (let i = 0; i < 520; i++) {
        await tx.add('notes', { date: '2027-04-10', text: `Note ${i}`, bedId: bed.id });
      }
    });
    await phone.sync();
    await pc.sync();
    expect(await pc.db.notes.count()).toBe(520);
  });

  it('go on by themselves after sync is turned off', async () => {
    const { phone, pc, bed } = await paired();
    await phone.end();
    expect(await phone.repo.getSetting('sync')).toBeNull();
    await phone.sync();
    expect(await problem(pc.sync())).toBe('unknown-code');
    expect((await pc.db.beds.get(bed.id))?.deletedAt).toBeNull();
    // And it can start again, from the other one.
    await pc.start();
    await pc.sync();
  });

  it('leave a device as it was when the code is not known', async () => {
    const { device } = await paired();
    const other = device();
    await other.repo.add('plots', aPlot());
    const before = await contents(other);
    expect(await problem(other.join(newCode()))).toBe('unknown-code');
    expect(await problem(other.start())).toBe('in-use');
    expect(await contents(other)).toEqual(before);
    expect(await other.repo.getSetting('sync')).toBeNull();
  });
});
