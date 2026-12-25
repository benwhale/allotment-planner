import type { Page } from '@playwright/test';

/** Days counted from today: -3 is three days ago, 2 is the day after tomorrow. */
type ByDay<T> = Readonly<Record<number, T>>;

export interface MadeUpWeather {
  /** Millimetres of rain, on the days that have any. */
  rain?: ByDay<number>;
  /** How likely the rain on a day to come is, in percent. 80 unless set. */
  chance?: ByDay<number>;
  /** Millimetres that sun and wind take out of the soil a day. 3 unless set, a usual June day. */
  dryingMm?: number;
  /**
   * Only the date is made up. A clock that Playwright makes up has frames and a stopwatch of its own,
   * which say nothing of how smooth anything is.
   */
  hasRealFrames?: boolean;
}

const DAY = 86_400;

/** In the page: today is another day, and the time goes on from there. */
function shiftDate(now: number) {
  const Real = Date;
  const ahead = now - Real.now();
  globalThis.Date = new Proxy(Real, {
    construct: (_, args: []) =>
      args.length > 0 ? new Real(...args) : new Real(Real.now() + ahead),
    get: (_, key) => (key === 'now' ? () => Real.now() + ahead : Reflect.get(Real, key)),
  });
}

/**
 * Stops the clock of the page at a summer's morning, and answers for the weather service. The plot
 * is at a made-up place. The test has to block service workers: what a page with one asks for goes
 * past `page.route` in WebKit, and out to the real service.
 */
export async function summerWeather(
  page: Page,
  { rain = {}, chance = {}, dryingMm = 3, hasRealFrames = false }: MadeUpWeather = {},
  now = new Date('2026-06-15T09:00:00+01:00'),
): Promise<void> {
  if (hasRealFrames) await page.addInitScript(shiftDate, now.getTime());
  else await page.clock.install({ time: now });
  await page.route('https://archive-api.open-meteo.com/**', (route) => route.abort());
  await page.route('https://api.open-meteo.com/v1/forecast?*', (route) => {
    const asked = new URL(route.request().url()).searchParams;
    const first = -Number(asked.get('past_days'));
    const count = Number(asked.get('forecast_days')) - first;
    const days = Array.from({ length: count }, (_, i) => first + i);
    const hours = days.flatMap((day) => Array.from({ length: 24 }, (_, hour) => ({ day, hour })));
    // Midnight at the plot, which is on summer time.
    const offset = 3600;
    const today = Math.floor((now.getTime() / 1000 + offset) / DAY) * DAY - offset;
    const each = <T>(of: (day: number) => T) => days.map(of);
    const hourly = <T>(of: (at: { day: number; hour: number }) => T) => hours.map(of);
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        utc_offset_seconds: offset,
        daily: {
          time: each((day) => today + day * DAY),
          temperature_2m_min: each(() => 11),
          temperature_2m_max: each(() => 21),
          precipitation_sum: each((day) => rain[day] ?? 0),
          et0_fao_evapotranspiration: each(() => dryingMm),
          precipitation_probability_max: each((day) => (rain[day] ? (chance[day] ?? 80) : 5)),
          wind_gusts_10m_max: each(() => 20),
          weather_code: each((day) => (rain[day] ? 61 : 1)),
          sunshine_duration: each(() => 8 * 3600),
        },
        hourly: {
          time: hourly(({ day, hour }) => today + day * DAY + hour * 3600),
          temperature_2m: hourly(() => 16),
          relative_humidity_2m: hourly(() => 65),
          cloud_cover: hourly(() => 40),
          wind_speed_10m: hourly(() => 10),
          // It falls in the afternoon, from two until four.
          precipitation: hourly(({ day, hour }) =>
            hour === 14 || hour === 15 ? (rain[day] ?? 0) / 2 : 0,
          ),
          soil_temperature_6cm: hourly(() => 15),
        },
      },
    });
  });
}

/** Tells the app where the plot is, which is what starts the weather. */
export async function setPlace(page: Page): Promise<void> {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'Type coordinates' }).click();
  const coordinates = page.getByRole('textbox', { name: 'Latitude, longitude' });
  await coordinates.fill('50.1, -1.9');
  await page.getByRole('button', { name: 'Use these' }).click();
  await page.getByText('Location saved').waitFor();
  // The form closes a moment later, and what stands below it moves up under a press.
  await coordinates.waitFor({ state: 'detached' });
}
