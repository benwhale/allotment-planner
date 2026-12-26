import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { addDays } from '@/domain/dates';
import type { ISODate, Structure, WateringEvent, WeatherDay } from '@/domain/types';
import { isButt, levelSeen, resolveWatering, usualSoak, type WateringChoice } from '@/domain/water';
import { steady } from '@/domain/water/fixtures/build';
import { aBed, aPlot } from '@/test/db';
import { weatherService } from '../weather';
import { readBedWater, readPlotWater, useBedWater, useButtAdvice, usePlotWater } from './hooks';
import { changeWatering, correctWatering, logWatering, removeWatering } from './log';

/** Midday on a summer's day in the UK. */
const NOW = Date.UTC(2027, 6, 20, 11);
const TODAY = '2027-07-20';
const location = { lat: 1.234, lon: 2.345, timezone: 'Europe/London' };

/** Weather already on the phone. A hot month without a drop, unless told otherwise. */
const kept = (rain: Record<ISODate, number> = {}): WeatherDay[] =>
  steady({ from: addDays(TODAY, -30), to: addDays(TODAY, 14), today: TODAY, rain }).map((d) => ({
    ...d,
    key: `1.23,2.35:${d.date}`,
    fetchedAt: NOW,
  }));

beforeEach(async () => {
  // Only the clock is held still: the database needs real timers.
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  // Offline throughout.
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  await act(() => Promise.all(db.tables.map((t) => t.clear())));
});
afterEach(async () => {
  // It keeps what it knows of a place, and the next test has other weather there.
  await act(() => weatherService.setLocation(null));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function aPlotWithABed(over: Parameters<typeof aPlot>[0] = { location }) {
  const { result: plot } = await repo.add('plots', aPlot(over));
  const { result: bed } = await repo.add('beds', aBed(plot.id));
  await repo.add('plantings', {
    plotId: plot.id,
    bedId: bed.id,
    cropId: 'carrot',
    methodId: 'direct-sow',
    layout: 'rows',
    seasonYear: 2027,
    plan: {},
    actual: { sowDirect: addDays(TODAY, -60) },
    seed: 1,
  });
  return { plot, bed };
}

/** A shed of 4 square metres, and a butt that was half full a week ago. */
async function aShedWithAButt(plotId: string) {
  const { result: shed } = await repo.add('structures', {
    plotId,
    kind: 'shed',
    name: 'Shed',
    shape: { type: 'rect', x: 600, y: 0, w: 250, h: 160 },
    z: 0,
  });
  const { result: butt } = await repo.add('structures', {
    plotId,
    kind: 'waterbutt',
    name: 'Water butt',
    shape: { type: 'circle', cx: 560, cy: 80, r: 34 },
    z: 0,
    butt: { capacityL: 200, roofStructureId: shed.id, levelL: 100, levelAt: addDays(TODAY, -7) },
  });
  return { shed, butt };
}

describe('usePlotWater', () => {
  it('works offline from what is on the phone, and follows what the user logs', async () => {
    await db.weatherDays.bulkPut(kept());
    const { plot, bed } = await aPlotWithABed();
    const { result } = renderHook(() => usePlotWater());
    const none = { beds: new Map(), butts: new Map(), poured: [] };
    expect(result.current).toEqual({ status: 'loading', ...none });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const dry = result.current.beds.get(bed.id);
    expect(dry).toMatchObject({ state: 'today', advice: { action: 'water' } });

    const { historyId } = await logWatering(
      dry ? [dry] : [],
      { kind: 'soak' },
      { date: TODAY, defaults: plot.defaults },
    );
    await waitFor(() => expect(result.current.beds.get(bed.id)?.state).toBe('wet'));
    expect(result.current.poured).toMatchObject([{ bedId: bed.id, date: TODAY, kind: 'soak' }]);
    await repo.undo({ historyId: historyId ?? -1 });
    await waitFor(() => expect(result.current.beds.get(bed.id)?.state).toBe('today'));
    expect(result.current.poured).toEqual([]);

    await repo.add('soilChecks', { bedId: bed.id, date: TODAY, state: 'moist' });
    await waitFor(() => expect(result.current.beds.get(bed.id)?.state).toBe('fine'));
    await repo.update('beds', bed.id, { soil: 'clay' });
    await waitFor(() =>
      expect(result.current.beds.get(bed.id)?.tawMm).toBeGreaterThan(dry?.tawMm ?? 99),
    );
  });

  it('is worked out once, however many places show it', async () => {
    await db.weatherDays.bulkPut(kept({ [TODAY]: 30 }));
    const { bed } = await aPlotWithABed();
    const map = renderHook(() => usePlotWater());
    const sheet = renderHook(() => useBedWater(bed.id));
    await waitFor(() => expect(sheet.result.current.status).toBe('ready'));
    await waitFor(() => expect(map.result.current.status).toBe('ready'));
    expect(sheet.result.current.water).toBe(map.result.current.beds.get(bed.id));
    expect(renderHook(() => useBedWater('another')).result.current).toEqual({ status: 'ready' });
  });

  it('can be read once, without a screen, and is the same answer', async () => {
    await db.weatherDays.bulkPut(kept());
    const { bed } = await aPlotWithABed();
    const { result, rerender } = renderHook(() => useBedWater(bed.id));
    await waitFor(() => expect(result.current.water?.planted).toBe(true));
    const shown = result.current.water;
    expect(await readBedWater(bed.id)).toEqual(shown);
    expect(await readBedWater('another')).toBeUndefined();
    // Reading it does not make the screens work it out again.
    rerender();
    expect(result.current.water).toBe(shown);

    // It does not wait for a screen to catch up.
    for (const [felt, state] of [
      ['dry', 'today'],
      ['wet', 'wet'],
    ] as const) {
      await repo.add('soilChecks', { bedId: bed.id, date: TODAY, state: felt });
      expect((await readBedWater(bed.id))?.state).toBe(state);
    }
  });

  it('can say what a bed asked for before a watering that is written down already', async () => {
    await db.weatherDays.bulkPut(kept());
    const { plot, bed } = await aPlotWithABed();
    const { result } = renderHook(() => useBedWater(bed.id));
    await waitFor(() => expect(result.current.water?.planted).toBe(true));
    const dry = result.current.water;
    if (!dry) throw new Error('No water');
    const soak = async (date: ISODate) => {
      const options = { date, defaults: plot.defaults };
      const [event] = (await logWatering([dry], { kind: 'soak' }, options)).result;
      return event?.id ?? '';
    };

    const before = await soak(addDays(TODAY, -3));
    const today = await soak(TODAY);
    expect(await readBedWater(bed.id)).toMatchObject({ state: 'wet', needLitres: 0 });
    const without = await readBedWater(bed.id, { without: [today] });
    expect(without).toMatchObject({ date: TODAY, state: 'fine', needLitres: 0 });

    const then = await readBedWater(bed.id, { on: addDays(TODAY, -3), without: [before] });
    expect(then).toMatchObject({ date: addDays(TODAY, -3), state: 'today' });
    expect(then?.needLitres).toBeGreaterThan(0);
    // Neither has a later watering anything to do with it, nor does a day to come make sense.
    expect(await readBedWater(bed.id, { on: addDays(TODAY, 3) })).toEqual(
      await readBedWater(bed.id),
    );
  });

  it.each([
    ['today', TODAY],
    ['three days ago', addDays(TODAY, -3)],
  ])('measures a soak of %s again by the bed as it was before it', async (_when, date) => {
    await db.weatherDays.bulkPut(kept());
    const { plot, bed } = await aPlotWithABed();
    const { defaults } = plot;
    await repo.add('soilChecks', { bedId: bed.id, date: addDays(TODAY, -4), state: 'wet' });
    const { result } = renderHook(() => useBedWater(bed.id));
    await waitFor(() => expect(result.current.water?.state).toBe('fine'));
    const waterOn = async (on: ISODate) => {
      const water = await readBedWater(bed.id, { on });
      if (!water) throw new Error('No water');
      return water;
    };

    const { result: events } = await logWatering(
      [await waterOn(date)],
      { kind: 'soak' },
      { date, defaults },
    );
    const event = events[0] as WateringEvent;
    const change = async (choice: WateringChoice) =>
      (await changeWatering([{ event, bed }], choice, defaults)).result[0];
    expect(await change({ kind: 'cans', cans: 2 })).toMatchObject({ kind: 'cans', litres: 20 });
    // By now the bed asks for another amount.
    const now = resolveWatering({ kind: 'soak' }, await waterOn(TODAY), defaults);
    expect(now.litres).not.toBe(event.litres);
    expect(await change({ kind: 'soak' })).toMatchObject({ kind: 'soak', litres: event.litres });
    expect(await db.wateringEvents.count()).toBe(1);
  });

  it('measures by the size of the bed while there is no weather', async () => {
    const { plot, bed } = await aPlotWithABed({});
    const { result: water } = renderHook(() => usePlotWater());
    await waitFor(() => expect(water.current.status).toBe('no-location'));
    const { defaults } = plot;
    const poured = [usualSoak(bed, defaults)];
    const { result } = await logWatering(poured, { kind: 'light' }, { date: TODAY, defaults });
    const event = result[0] as WateringEvent;
    const changed = await changeWatering([{ event, bed }], { kind: 'soak' }, defaults);
    expect(changed.result[0]?.litres).toBe(Math.ceil(poured[0]?.soakLitres ?? 0));
  });

  it('changes a round of beds in one step', async () => {
    await db.weatherDays.bulkPut(kept());
    const { plot, bed } = await aPlotWithABed();
    const { result: water } = renderHook(() => usePlotWater());
    await waitFor(() => expect(water.current.status).toBe('ready'));
    const { id: _, ...sameAgain } = bed;
    const other = (await repo.add('beds', { ...sameAgain, name: 'Other' })).result;
    const { defaults } = plot;
    const beds = [bed, other];
    const sizes = beds.map((b) => usualSoak(b, defaults));
    const { result } = await logWatering(sizes, { kind: 'soak' }, { date: TODAY, defaults });
    const round = result.map((event, i) => ({ event, bed: beds[i] as typeof bed }));

    const { historyId } = await changeWatering(round, { kind: 'cans', cans: 3 }, defaults);
    const litres = async () => (await db.wateringEvents.toArray()).map((e) => e.litres);
    expect(await litres()).toEqual([30, 30]);
    await repo.undo({ historyId: historyId ?? -1 });
    expect(await litres()).toEqual(result.map((e) => e.litres));

    // A soak takes longer to work out than a number of cans, but the last of two taps counts.
    await Promise.all([
      changeWatering(round, { kind: 'soak' }, defaults),
      changeWatering(round, { kind: 'cans', cans: 4 }, defaults),
    ]);
    expect(await litres()).toEqual([40, 40]);
  });

  it('fills the butts from the rain on their roofs, and empties them by what is taken out', async () => {
    await db.weatherDays.bulkPut(kept({ [addDays(TODAY, -2)]: 10.5 }));
    const { plot, bed } = await aPlotWithABed();
    const { shed, butt } = await aShedWithAButt(plot.id);
    const { result } = renderHook(() => usePlotWater());
    // 10 mm of it runs off 4 square metres, less a fifth: 32 litres.
    await waitFor(() => expect(result.current.butts.get(butt.id)?.levelL).toBeCloseTo(132));
    expect(result.current.lastButt).toBeUndefined();

    const cans = { kind: 'cans', cans: 5 } as const;
    const { defaults } = plot;
    const size = usualSoak(bed, defaults);
    const options = { date: TODAY, defaults, sourceButtId: butt.id };
    const { result: poured, historyId } = await logWatering([size], cans, options);
    await waitFor(() => expect(result.current.butts.get(butt.id)?.levelL).toBeCloseTo(82));
    expect(result.current.lastButt?.structureId).toBe(butt.id);
    // It came from the tap after all.
    const change = await correctWatering(poured, { sourceButtId: undefined });
    await waitFor(() => expect(result.current.butts.get(butt.id)?.levelL).toBeCloseTo(132));
    await repo.undo({ historyId: change.historyId ?? -1 });
    await repo.undo({ historyId: historyId ?? -1 });
    expect(await db.wateringEvents.filter((e) => e.deletedAt === null).count()).toBe(0);

    // The rain of before is still in it once the shed has gone, but there is none to come.
    await repo.remove('structures', shed.id);
    await waitFor(() => expect(result.current.butts.get(butt.id)?.roofM2).toBe(0));
    expect(result.current.butts.get(butt.id)?.levelL).toBeCloseTo(132);
  });

  it('goes on saying what the user saw in a butt when a watering from before is put right', async () => {
    const { plot, bed } = await aPlotWithABed();
    const { butt } = await aShedWithAButt(plot.id);
    const { defaults } = plot;
    const cans = (n: number) => ({ kind: 'cans', cans: n }) as const;
    const levelNow = async () => (await readPlotWater()).butts.get(butt.id)?.levelL;
    const logged = await logWatering([usualSoak(bed, defaults)], cans(4), {
      date: TODAY,
      defaults,
    });

    // An hour later the butt is half full.
    vi.setSystemTime(NOW + 3_600_000);
    const row = (await db.structures.get(butt.id)) as Structure;
    if (!isButt(row)) throw new Error('Not a butt');
    const now = { date: TODAY, hour: 13 };
    const seen = { ...row.butt, ...levelSeen(row, 100, now, logged.result) };
    await repo.update('structures', butt.id, { butt: seen });
    expect(await levelNow()).toBe(100);

    // The water came from there, and it was more, and yesterday, or not at all.
    vi.setSystemTime(NOW + 7_200_000);
    const steps = [
      () => correctWatering(logged.result, { sourceButtId: butt.id }),
      (event: WateringEvent) => changeWatering([{ event, bed }], cans(7), defaults),
      (event: WateringEvent) => correctWatering([event], { date: addDays(TODAY, -1) }),
      (event: WateringEvent) => correctWatering([event], { date: TODAY }),
      (event: WateringEvent) => removeWatering(event),
    ];
    const history: (number | null)[] = [];
    for (const step of steps) {
      const [event] = await db.wateringEvents.toArray();
      const { historyId } = await step(event as WateringEvent);
      history.push(historyId);
      expect(await levelNow()).toBe(100);
    }
    for (const historyId of history.reverse()) {
      expect(await repo.undo({ historyId: historyId ?? -1 })).toMatchObject({ ok: true });
      expect(await levelNow()).toBe(100);
    }

    // What is taken out after that does count.
    const options = { date: TODAY, defaults, sourceButtId: butt.id };
    const later = await logWatering([usualSoak(bed, defaults)], cans(3), options);
    expect(await levelNow()).toBe(70);
    await changeWatering(
      later.result.map((event) => ({ event, bed })),
      cans(5),
      defaults,
    );
    expect(await levelNow()).toBe(50);
  });

  it('knows without any weather what was taken out of a butt', async () => {
    const { plot, bed } = await aPlotWithABed({});
    const { butt } = await aShedWithAButt(plot.id);
    const { defaults } = plot;
    const options = { date: TODAY, defaults, sourceButtId: butt.id };
    await logWatering([usualSoak(bed, defaults)], { kind: 'cans', cans: 3 }, options);
    // An action does not wait for the screens to hear about the weather either.
    expect((await readPlotWater()).butts.get(butt.id)?.levelL).toBe(70);
    const { result } = renderHook(() => usePlotWater());
    await waitFor(() => expect(result.current.status).toBe('no-location'));
    expect(result.current.butts.get(butt.id)).toMatchObject({ levelL: 70, name: 'Water butt' });
  });

  it('says where a butt would earn its keep, by the usual weather of the plot', async () => {
    const { plot } = await aPlotWithABed();
    const { result } = renderHook(() => useButtAdvice());
    await waitFor(() => expect(result.current?.[0]?.kind).toBe('no-roof'));
    const { shed, butt } = await aShedWithAButt(plot.id);
    await repo.remove('structures', butt.id);
    await waitFor(() =>
      expect(result.current).toMatchObject([{ kind: 'add', roofId: shed.id, capacityL: 200 }]),
    );
  });

  it('says what is missing', async () => {
    const { plot } = await aPlotWithABed({});
    const { result } = renderHook(() => usePlotWater());
    await waitFor(() => expect(result.current.status).toBe('no-location'));
    await repo.update('plots', plot.id, { location });
    await waitFor(() => expect(result.current.status).toBe('no-weather'));
    expect(result.current.beds.size).toBe(0);
    const [bed] = await db.beds.toArray();
    expect(await readBedWater(bed?.id ?? '')).toBeUndefined();
  });
});
