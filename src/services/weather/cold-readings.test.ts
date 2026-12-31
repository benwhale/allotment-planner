import { expect, it } from 'vitest';
import { aDay } from '@/domain/schedule/test-crops';
import { aPlot, testDb } from '@/test/db';
import { saveColdReading } from './cold-readings';

const days = [aDay('2027-01-07', { tMinC: 1 }), aDay('2027-01-08', { tMinC: -1 })];
const reading = { date: '2027-01-08', since: '2027-01-06', minC: -3 };

async function setUp() {
  const on = testDb();
  const { result: plot } = await on.repo.add('plots', aPlot());
  const live = async () => (await on.db.coldReadings.toArray()).filter((r) => !r.deletedAt);
  return { on, plot, live };
}

it('keeps what the weather service had for the same nights', async () => {
  const { on, plot, live } = await setUp();
  await saveColdReading(plot.id, reading, days, on);
  expect(await live()).toMatchObject([{ ...reading, areaMinC: -1 }]);
});

it('saves a reading without it when the weather is not known', async () => {
  const { on, plot, live } = await setUp();
  await saveColdReading(plot.id, reading, [], on);
  const [row] = await live();
  expect(row).toMatchObject(reading);
  expect(row).not.toHaveProperty('areaMinC');
});

it('replaces one of the same day, as one step to undo', async () => {
  const { on, plot, live } = await setUp();
  await saveColdReading(plot.id, reading, days, on);
  const { historyId } = await saveColdReading(plot.id, { ...reading, minC: 2 }, days, on);
  expect(await live()).toMatchObject([{ minC: 2 }]);
  await on.repo.undo({ historyId: historyId ?? -1 });
  expect(await live()).toMatchObject([{ minC: -3 }]);
});
