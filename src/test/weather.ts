/** Replies in the shape of Open-Meteo's, made up for tests. Used by Vitest and by Playwright. */
import history from '../domain/frost/fixtures/daily-minimum-1996-2025.json' with { type: 'json' };

const HOUR = 3600;
const DAY = 24 * HOUR;

export interface MadeUpDay {
  minC: number;
  maxC: number;
  /** Falls from 14:00 to 16:00. */
  rainMm: number;
  rainProb: number;
  /** WMO weather code. */
  code: number;
  sunHours: number;
  cloudPct: number;
  windKmh: number;
  /** All day long. Blight likes it from 90 on. */
  humidityPct: number;
  /** At 6 cm, where seeds and roots are. */
  soilC: number;
}

const plainDay: MadeUpDay = {
  minC: 4.4,
  maxC: 11.6,
  rainMm: 0,
  rainProb: 5,
  code: 2,
  sunHours: 4,
  cloudPct: 60,
  windKmh: 12,
  humidityPct: 75,
  soilC: 9,
};

/** Coldest at five in the morning and warmest at five in the afternoon. */
const temperatureAt = (hour: number, { minC, maxC }: MadeUpDay) =>
  minC + ((maxC - minC) * (1 - Math.cos((Math.PI * (hour - 5)) / 12))) / 2;

/**
 * The answer to a forecast request for British Summer Time or winter time. `dayOf` says what is
 * special about a day: 0 is today, -1 yesterday.
 */
export function forecastReply(
  request: string,
  { today, summer }: { today: string; summer: boolean },
  dayOf: (day: number) => Partial<MadeUpDay> = () => ({}),
) {
  const ask = new URL(request).searchParams;
  const past = Number(ask.get('past_days'));
  const offset = summer ? HOUR : 0;
  const start = Date.parse(today) / 1000 - offset - past * DAY;
  const days = Array.from({ length: past + Number(ask.get('forecast_days')) }, (_, n) => ({
    ...plainDay,
    ...dayOf(n - past),
  }));
  const hours = days.flatMap((day) => Array.from({ length: 24 }, (_, hour) => ({ ...day, hour })));
  return {
    utc_offset_seconds: offset,
    daily: {
      time: days.map((_, n) => start + n * DAY),
      temperature_2m_min: days.map((d) => d.minC),
      temperature_2m_max: days.map((d) => d.maxC),
      precipitation_sum: days.map((d) => d.rainMm),
      et0_fao_evapotranspiration: days.map(() => 2.1),
      precipitation_probability_max: days.map((d) => d.rainProb),
      wind_gusts_10m_max: days.map((d) => d.windKmh * 2),
      weather_code: days.map((d) => d.code),
      sunshine_duration: days.map((d) => d.sunHours * HOUR),
    },
    hourly: {
      time: hours.map((_, n) => start + n * HOUR),
      temperature_2m: hours.map((h) => temperatureAt(h.hour, h)),
      relative_humidity_2m: hours.map((h) => h.humidityPct),
      cloud_cover: hours.map((h) => h.cloudPct),
      wind_speed_10m: hours.map((h) => h.windKmh),
      // Each value is the rain of the hour before its time.
      precipitation: hours.map((h) => (h.hour === 15 || h.hour === 16 ? h.rainMm / 2 : 0)),
      soil_temperature_6cm: hours.map((h) => h.soilC),
    },
  };
}

/**
 * The answer to a request for past weather: thirty years of real minimum temperatures from a public
 * sample place in the Midlands. They put the last frost on about 16 April, safe by 5 May.
 */
export function archiveReply(request: string) {
  const ask = new URL(request).searchParams;
  const [from, to] = ['start_date', 'end_date'].map((d) => Date.parse(ask.get(d) ?? '') / 1000);
  const first = Date.parse(history.from) / 1000;
  const values = history.values.map((value, n) => ({ at: first + n * DAY, minC: value / 100 }));
  const kept = values.filter(({ at }) => at >= (from ?? 0) && at <= (to ?? 0));
  const same = (value: number) => kept.map(() => value);
  return {
    utc_offset_seconds: 0,
    daily: {
      time: kept.map(({ at }) => at),
      temperature_2m_min: kept.map(({ minC }) => minC),
      temperature_2m_max: same(12),
      precipitation_sum: same(2),
      et0_fao_evapotranspiration: same(1.5),
    },
  };
}
