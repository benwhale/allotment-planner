import { describe, expect, it } from 'vitest';
import { restorePhotos, shownPhotos } from '@/db';
import { testDb } from '@/test/db';
import { fitted } from '.';
import { crc32, readZip, writeZip } from './zip';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('fitted', () => {
  it('brings the longest side down to 1600 px and leaves a small photo alone', () => {
    expect(fitted(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitted(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitted(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitted(9000, 1)).toEqual({ width: 1600, height: 1 });
  });
});

describe('zip', () => {
  it('has the checksum that everybody else has', () => {
    expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
  });

  it('reads back what it wrote, and leaves out a photo that is gone', async () => {
    const contents = ['one', null, 'and three'];
    const zip = await writeZip(['a.jpg', 'gone.jpg', 'é.jpg'], async (n) => {
      const text = contents[n];
      return text ? new Blob([text]) : null;
    });
    const files = readZip(await zip.arrayBuffer());
    expect(files?.map(({ name, bytes }) => [name, new TextDecoder().decode(bytes)])).toEqual([
      ['a.jpg', 'one'],
      ['é.jpg', 'and three'],
    ]);
  });

  it('knows another file, a damaged one and one that was cut short', async () => {
    const zip = await writeZip(['a.jpg'], async () => new Blob(['some picture']));
    const good = await zip.arrayBuffer();
    expect(readZip(new ArrayBuffer(8))).toBeNull();
    expect(readZip(good.slice(0, 40))).toBeNull();
    const damaged = new Uint8Array(good.slice(0));
    damaged[36] = 0;
    expect(readZip(damaged.buffer)).toBeNull();
  });
});

describe('restorePhotos', () => {
  it('adds what is missing under its own id, and leaves the rest', async () => {
    const { db, repo } = testDb();
    const photo = { jpeg: bytes('x').buffer, width: 4, height: 3, takenAt: 0 };
    const { result } = await repo.add('photos', photo);
    const row = { ...result, ...photo };
    expect(
      await restorePhotos(db, [
        { ...row, width: 9 },
        { ...row, id: 'other' },
      ]),
    ).toBe(1);
    expect((await db.photos.get(result.id))?.width).toBe(4);
    expect(await db.photos.get('other')).toMatchObject({ width: 4, deletedAt: null });
  });

  it('brings a deleted one back only where an entry still shows it', async () => {
    const { db, repo } = testDb();
    const photo = { jpeg: bytes('x').buffer, width: 4, height: 3, takenAt: 0 };
    const { result } = await repo.add('photos', photo);
    await repo.remove('photos', result.id);
    const row = { ...result, ...photo };
    expect(await restorePhotos(db, [row])).toBe(0);
    await repo.add('notes', { date: '2027-07-01', text: '', photoIds: [result.id] });
    expect(await restorePhotos(db, [row])).toBe(1);
  });

  it('counts a seed packet as an entry that shows it', async () => {
    const { db, repo } = testDb();
    const photo = { jpeg: bytes('x').buffer, width: 4, height: 3, takenAt: 0 };
    const { result } = await repo.add('photos', photo);
    const packet = await repo.add('seedPackets', {
      cropId: 'leek',
      varietyName: 'Musselburgh',
      photoIds: [result.id],
    });
    expect([...(await shownPhotos(db))]).toEqual([result.id]);
    await repo.remove('photos', result.id);
    expect(await restorePhotos(db, [{ ...result, ...photo }])).toBe(1);
    await repo.remove('seedPackets', packet.result.id);
    expect([...(await shownPhotos(db))]).toEqual([]);
  });
});
