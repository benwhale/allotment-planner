import { afterEach, describe, expect, it, vi } from 'vitest';
import archive from './fixtures/archive.json';
import clocksGoBack from './fixtures/clocks-go-back.json';
import forecast from './fixtures/forecast.json';
import { archiveUrl, forecastUrl, openMeteo, parseArchive, parseForecast } from './open-meteo';
import { placeOf, WeatherError } from './provider';

const place = placeOf({ lat: 1.23456, lon: 2.34567, timezone: 'Europe/London' });
const on = { today: '2026-12-23', fetchedAt: 1000 };

afterEach(() => vi.unstubAllGlobals());

describe('placeOf', () => {
  it('rounds to about a kilometre and gives one key for one place', () => {
    expect(place).toMatchObject({ key: '1.23,2.35', lat: 1.23, lon: 2.35 });
    const nearZero = placeOf({ lat: -0.001, lon: -0.004, timezone: 'Europe/London' });
    expect(nearZero.key).toBe('0.00,0.00');
    expect(Object.is(nearZero.lat, 0)).toBe(true);
  });
});

describe('requests', () => {
  it('send only rounded coordinates, the time zone and what is asked for', () => {
    const url = new URL(forecastUrl(place, { pastDays: 92, forecastDays: 16 }));
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '1.23',
      longitude: '2.35',
      timezone: 'Europe/London',
      timeformat: 'unixtime',
      past_days: '92',
      forecast_days: '16',
      daily: expect.stringContaining('et0_fao_evapotranspiration'),
      hourly: expect.stringContaining('soil_temperature_6cm'),
    });
  });

  it('ask for history from one consistent dataset', () => {
    const url = new URL(archiveUrl(place, '1996-01-01', '2025-12-31'));
    expect(url.host).toBe('archive-api.open-meteo.com');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      start_date: '1996-01-01',
      end_date: '2025-12-31',
      models: 'era5_seamless',
    });
  });
});

describe('a recorded forecast', () => {
  const days = parseForecast(forecast, place, on);
  const day = (date: string) => days.find((d) => d.date === date);

  it('becomes one row a day, without the last day that has no values yet', () => {
    expect(days).toHaveLength(19);
    expect(days[0]?.date).toBe('2026-12-19');
    expect(days.at(-1)?.date).toBe('2027-01-06');
    expect(days.filter((d) => d.kind === 'observed').map((d) => d.date)).toEqual([
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
    ]);
  });

  it('keeps every field for today', () => {
    expect(day('2026-12-23')).toEqual({
      key: '1.23,2.35:2026-12-23',
      date: '2026-12-23',
      kind: 'forecast',
      rainMm: 0.7,
      et0Mm: 0.81,
      tMinC: 5.9,
      tMaxC: 12,
      rainProb: 25,
      gustKmh: 52.6,
      weatherCode: 53,
      sunHours: 3.9,
      soilTemp6cmC: 6.2,
      humidHours90: 5,
      // Stamped 01:00, so it fell between midnight and one. The 0.1 before it fell yesterday.
      rainByHourMm: [0.7, ...Array(23).fill(0)],
      night: { minC: 5.9, cloudPct: expect.any(Number), windKmh: expect.any(Number) },
      fetchedAt: 1000,
    });
  });

  it('counts the rain of a day from midnight to midnight', () => {
    // The source adds up 23:00 to 23:00, so it gives the last 0.1 of the 22nd to the 23rd.
    const { time, precipitation_sum: given } = forecast.daily;
    const start = Date.UTC(2026, 11, 22) / 1000;
    expect(given.slice(time.indexOf(start)).slice(0, 2)).toEqual([0, 0.8]);
    expect([day('2026-12-22')?.rainMm, day('2026-12-23')?.rainMm]).toEqual([0.1, 0.7]);
  });

  it('has hourly rain for past days, today and the next two days', () => {
    const withHours = days.filter((d) => d.rainByHourMm);
    expect(withHours.map((d) => d.date)).toEqual(days.slice(0, 7).map((d) => d.date));
    expect(withHours.at(-1)?.date).toBe('2026-12-25');
    const fell = (date: string) =>
      day(date)?.rainByHourMm?.flatMap((mm, hour) => (mm > 0 ? [[hour, mm]] : []));
    // The recording stamps these six values 10:00 to 15:00.
    expect(fell('2026-12-21')).toEqual([
      [9, 0.1],
      [10, 0.1],
      [11, 0.5],
      [12, 1.8],
      [13, 1.5],
      [14, 0.5],
    ]);
    expect(fell('2026-12-22')).toEqual([[23, 0.1]]);
  });

  it('works out each night from the evening before to nine in the morning', () => {
    // 18:00 on the 23rd to 09:00 on the 24th: 10.0 at the start, 9.2 by eight in the morning.
    expect(day('2026-12-24')?.night).toMatchObject({ minC: 9.2 });
    expect(day('2027-01-01')?.night?.minC).toBeLessThan(0);
    // The first evening is not in the reply, so the coldest hour could be missing.
    expect(day('2026-12-19')).not.toHaveProperty('night');
  });
});

describe('days when the clocks change', () => {
  const days = parseForecast(clocksGoBack, place, { today: '2026-10-24', fetchedAt: 1 });

  it('reads hours in local time on both sides of the change', () => {
    // Summer time: nine o'clock is 08:00 UTC on the 24th, and 09:00 UTC after the change.
    expect(days.map((d) => d.soilTemp6cmC)).toEqual([6.8, 8.4, 7.9]);
    // The rain stamped 08:00 UTC fell from 07:00 to 08:00 UTC, which was eight to nine.
    expect(days[0]?.rainByHourMm?.slice(7, 11)).toEqual([0, 0.3, 0.7, 0.2]);
  });

  it('counts both of the hours that share a name', () => {
    // On 31 October 2027 one o'clock comes twice: at 00:00 UTC, and again an hour later.
    const start = Date.UTC(2027, 9, 29, 23) / 1000;
    const time = Array.from({ length: 24 + 25 }, (_, h) => start + h * 3600);
    const firstOneOClock = time.indexOf(Date.UTC(2027, 9, 31, 0) / 1000);
    const only = (value: number, usual: number) =>
      time.map((_, h) => (h === firstOneOClock ? value : usual));
    const [, sunday] = parseForecast(
      {
        utc_offset_seconds: 3600,
        daily: {
          time: [start, start + 24 * 3600],
          temperature_2m_min: [3, -1],
          temperature_2m_max: [9, 9],
          precipitation_sum: [0, 0],
          et0_fao_evapotranspiration: [1, 1],
        },
        hourly: { time, temperature_2m: only(-1, 3), relative_humidity_2m: only(95, 80) },
      },
      place,
      { today: '2027-10-30', fetchedAt: 1 },
    );
    expect(sunday).toMatchObject({ date: '2027-10-31', night: { minC: -1 }, humidHours90: 1 });
  });

  it('counts the 23 hours of the day when they go forward as a whole day', () => {
    // 28 March 2027 runs from 00:00 to 23:00 UTC, without an hour from one to two o'clock.
    const start = Date.UTC(2027, 2, 28) / 1000;
    const time = Array.from({ length: 24 }, (_, h) => start + h * 3600);
    const [sunday] = parseForecast(
      {
        utc_offset_seconds: 0,
        daily: {
          time: [start],
          temperature_2m_min: [3],
          temperature_2m_max: [9],
          precipitation_sum: [9.9],
          et0_fao_evapotranspiration: [1],
        },
        // The first of these fell on the evening of the 27th.
        hourly: { time, precipitation: time.map(() => 0.2) },
      },
      place,
      { today: '2027-03-28', fetchedAt: 1 },
    );
    expect(sunday?.rainMm).toBe(4.6);
    expect(sunday?.rainByHourMm?.slice(0, 3)).toEqual([0.2, 0, 0.2]);
  });
});

describe('incomplete replies', () => {
  const start = Date.UTC(2027, 5, 1) / 1000;
  const reply = (daily: object, hourly: object = { time: [] }) => ({
    utc_offset_seconds: 3600,
    daily: {
      time: [start - 3600, start + 23 * 3600],
      temperature_2m_min: [8, 9],
      temperature_2m_max: [18, 19],
      precipitation_sum: [0, 1],
      et0_fao_evapotranspiration: [3, 4],
      ...daily,
    },
    hourly,
  });
  const parse = (value: unknown) =>
    parseForecast(value, place, { today: '2027-06-01', fetchedAt: 1 });

  it('applies the offset of the reply to dates', () => {
    expect(parse(reply({})).map((d) => d.date)).toEqual(['2027-06-01', '2027-06-02']);
  });

  it('leaves out a day that lacks a value the water model needs', () => {
    expect(parse(reply({ et0_fao_evapotranspiration: [3, null] }))).toHaveLength(1);
    expect(parse(reply({ precipitation_sum: undefined }))).toEqual([]);
  });

  it('leaves out optional fields instead of guessing them', () => {
    const [day] = parse(reply({ wind_gusts_10m_max: [null, 20] }));
    expect(day).toEqual({
      key: '1.23,2.35:2027-06-01',
      date: '2027-06-01',
      kind: 'forecast',
      rainMm: 0,
      et0Mm: 3,
      tMinC: 8,
      tMaxC: 18,
      fetchedAt: 1,
    });
  });

  it('counts a night from 18:00 to 09:00', () => {
    const time = Array.from({ length: 48 }, (_, h) => start - 3600 + h * 3600);
    /** The second night when every hour has 9 °C except one, which is freezing. */
    const coldAt = (cold: number) => {
      const [, second] = parse(
        reply({}, { time, temperature_2m: time.map((_, h) => (h === cold ? 0 : 9)) }),
      );
      return second?.night?.minC;
    };
    expect([17, 18, 24 + 9, 24 + 10].map(coldAt)).toEqual([9, 0, 0, 9]);
  });

  it('keeps a night with a temperature but no cloud or wind', () => {
    const time = Array.from({ length: 48 }, (_, h) => start - 3600 + h * 3600);
    const [, second] = parse(reply({}, { time, temperature_2m: time.map((_, h) => 20 - h * 0.1) }));
    expect(second?.night).toEqual({ minC: 16.7 });
    expect(second).not.toHaveProperty('rainByHourMm');
  });

  it('refuses a reply in another shape', () => {
    expect(() => parse({ error: true })).toThrow(WeatherError);
    expect(() => parse('<html>')).toThrow(WeatherError);
  });
});

describe('a recorded history', () => {
  it('becomes daily climate values', () => {
    const days = parseArchive(archive);
    expect(days).toHaveLength(8);
    expect(days.at(-1)).toEqual({
      date: '2025-12-31',
      tMinC: -2.5,
      tMaxC: 3.2,
      rainMm: 0,
      et0Mm: 0.29,
    });
  });
});

describe('the network', () => {
  const ask = (signal = new AbortController().signal) =>
    openMeteo.history(place, '2025-12-24', '2025-12-31', signal);
  const answer = (body: unknown, init?: ResponseInit) => {
    const fetching = vi.fn(async () => new Response(JSON.stringify(body), init));
    vi.stubGlobal('fetch', fetching);
    return fetching;
  };
  const failure = async (promise: Promise<unknown>) => {
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(WeatherError);
    return error as WeatherError;
  };

  it('returns what the service says', async () => {
    const fetching = answer(archive);
    expect(await ask()).toHaveLength(8);
    expect(fetching).toHaveBeenCalledWith(
      expect.stringContaining('latitude=1.23&longitude=2.35'),
      expect.objectContaining({ referrerPolicy: 'no-referrer' }),
    );
  });

  it('passes on how long to wait when the service is busy', async () => {
    answer(
      { error: true, reason: 'Daily API request limit exceeded.' },
      { status: 429, headers: { 'Retry-After': '120' } },
    );
    const error = await failure(ask());
    expect(error).toMatchObject({ kind: 'busy', retryAfterMs: 120_000 });
    expect(error.message).toContain('Daily API request limit exceeded');
  });

  it('tells other errors apart from having no connection', async () => {
    answer({}, { status: 500 });
    expect(await failure(ask())).toMatchObject({ kind: 'failed', retryAfterMs: undefined });
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    expect((await failure(ask())).kind).toBe('failed');
    vi.stubGlobal('navigator', { onLine: false });
    expect((await failure(ask())).kind).toBe('offline');
  });

  it('gives up on a reply that never comes', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'fetch',
      (_: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    );
    const result = failure(ask());
    await vi.advanceTimersByTimeAsync(30_000);
    expect((await result).kind).toBe('failed');
    vi.useRealTimers();
  });
});
