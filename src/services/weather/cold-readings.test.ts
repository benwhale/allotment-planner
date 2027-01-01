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

it('ends the reading after it at a visit that is written down late', async () => {
  const { on, plot, live } = await setUp();
  const week = [3, -7, 2, 1].map((minC, n) => aDay(`2027-01-1${n}`, { tMinC: minC }));
  await saveColdReading(plot.id, { date: '2027-01-13', since: '2027-01-09', minC: 1 }, week, on);
  expect(await live()).toMatchObject([{ areaMinC: -7 }]);
  await saveColdReading(plot.id, { date: '2027-01-11', since: '2027-01-09', minC: -7 }, week, on);
  const rows = (await live()).sort((a, b) => a.date.localeCompare(b.date));
  expect(rows).toMatchObject([
    { date: '2027-01-11', areaMinC: -7 },
    { date: '2027-01-13', since: '2027-01-11', areaMinC: 1 },
  ]);
  // Without the weather, the figure for the longer time must not stay.
  await saveColdReading(plot.id, { date: '2027-01-12', since: '2027-01-11', minC: 2 }, [], on);
  const last = (await live()).find(({ date }) => date === '2027-01-13');
  expect(last).toMatchObject({ since: '2027-01-12' });
  expect(last).not.toHaveProperty('areaMinC');
});

it('keeps the weather of a reading that is corrected after the service has forgotten it', async () => {
  const { on, plot, live } = await setUp();
  await saveColdReading(plot.id, reading, days, on);
  await saveColdReading(plot.id, { ...reading, minC: -2 }, [], on);
  expect(await live()).toMatchObject([{ minC: -2, areaMinC: -1 }]);
  await saveColdReading(plot.id, { ...reading, since: '2027-01-01' }, [], on);
  expect((await live())[0]).not.toHaveProperty('areaMinC');
});

it('fills in the weather of an earlier reading once it is known', async () => {
  const { on, plot, live } = await setUp();
  await saveColdReading(plot.id, reading, [], on);
  await saveColdReading(plot.id, { date: '2027-01-15', since: '2027-01-08', minC: 0 }, days, on);
  expect((await live()).find(({ date }) => date === reading.date)).toMatchObject({ areaMinC: -1 });
});
