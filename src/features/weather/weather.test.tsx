import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { useFrostDates, weatherService } from '@/services/weather';
import { aPlot } from '@/test/db';
import { archiveReply, forecastReply } from '@/test/weather';
import { FrostSection } from './FrostSection';
import { ThermometerScreen } from './ThermometerScreen';
import { WeatherSection } from './WeatherSection';

const reply = (body: unknown) => new Response(JSON.stringify(body));
/** The 30 years of the sample place, so many degrees warmer. */
const warmer = (degrees: number) => (url: string) => {
  const { daily, ...rest } = archiveReply(url);
  const lows = daily.temperature_2m_min.map((c) => c + degrees);
  return reply({ ...rest, daily: { ...daily, temperature_2m_min: lows } });
};
const refused = (status: number, headers = {}) => new Response('{}', { status, headers });

/** What the weather service answers, for a forecast and for the 30 years before. */
function serve(forecast: () => Response, history = (url: string) => reply(archiveReply(url))) {
  vi.stubGlobal('fetch', async (url: string) =>
    url.includes('archive') ? history(url) : forecast(),
  );
}
const calm = (today: string) => () =>
  reply(forecastReply('https://example.org/?past_days=7&forecast_days=7', { today, summer: true }));

beforeEach(async () => {
  // Ten in the morning in Britain.
  vi.setSystemTime(Date.UTC(2026, 3, 20, 9));
  await Promise.all(db.tables.map((t) => t.clear()));
  await repo.add('plots', aPlot({ location: { lat: 1.23, lon: 2.34, timezone: 'Europe/London' } }));
});
afterEach(() => {
  // First, so that nothing on the screen still asks for the weather while it goes.
  cleanup();
  weatherService.setLocation(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the weather in Settings', () => {
  it('says why there is none, and when it tries again', async () => {
    serve(() => refused(429, { 'Retry-After': '7200' }));
    render(<WeatherSection />);
    const news = await screen.findByText('The weather service is busy.');
    expect(news.parentElement?.textContent).toBe(
      'The weather service is busy. There is no weather yet. Next try at 12:00.',
    );
  });

  it('promises no time while the phone has no connection', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    render(<WeatherSection />);
    const news = await screen.findByText('No connection.');
    expect(news.parentElement?.textContent).toBe('No connection. There is no weather yet.');
  });

  it('reads the news out by itself, but not the age, which changes every minute', async () => {
    serve(calm('2026-04-20'));
    render(<WeatherSection />);
    await waitFor(() => {
      const news = screen.getByRole('status');
      expect(news.parentElement?.textContent).toBe('Updated just now');
      expect(news.textContent).toBe('Updated');
    });
  });

  it('does not make up what it no longer knows', async () => {
    serve(calm('2026-04-20'));
    render(<WeatherSection />);
    await screen.findByText('No rain to speak of in the next two days');
    cleanup();
    weatherService.setLocation(null);

    // The test forecast reaches seven days, so on the last of them tomorrow is unknown.
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    vi.setSystemTime(Date.UTC(2026, 3, 26, 9));
    render(<WeatherSection />);
    await screen.findByText('This forecast ends before the next two days are over');
    cleanup();
    weatherService.setLocation(null);

    vi.setSystemTime(Date.UTC(2026, 3, 27, 9));
    render(<WeatherSection />);
    await screen.findByText('The last forecast ended before today.');
  });
});

describe('the frost dates in Settings', () => {
  it('are typical ones while the 30 years cannot be had', async () => {
    serve(calm('2026-04-20'), () => refused(500));
    render(<FrostSection />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/^30 years of local weather have not loaded yet/)).toBeTruthy();
    expect(screen.getByText(/^Usually about 25 Apr, and safe from about 8 May\./)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('say what a sheltered plot changes', async () => {
    serve(calm('2026-04-20'));
    render(<FrostSection />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByLabelText('Sheltered'));
    const effect = /Frost ends 6 days earlier and starts 6 days later, and nights count as 1 °C w/;
    expect(await screen.findByText(effect)).toBeTruthy();
  });

  it('are those of the next spring once this one is over, and of this autumn until New Year', async () => {
    vi.setSystemTime(Date.UTC(2026, 6, 1, 9));
    serve(calm('2026-07-01'));
    render(<FrostSection />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByLabelText('Use my own dates'));
    const field = (label: string) => screen.findByLabelText<HTMLInputElement>(label);
    expect(await field('No frost after')).toMatchObject({ min: '2027-02-01', max: '2027-07-31' });
    expect((await field('No frost after')).value).toMatch(/^2027-/);
    expect(await field('Frost can come from')).toMatchObject({
      min: '2026-08-01',
      max: '2026-12-31',
    });
    expect((await field('Frost can come from')).value).toMatch(/^2026-/);
  });

  it('say how many years had no frost, because those have no dot', async () => {
    serve(calm('2026-04-20'), warmer(3));
    render(<FrostSection />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/In 10 of the 30 years there was none before New Year\./));
    expect(
      screen.getByRole('img', { name: /^First frost in autumn in 20 past years/ }),
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: /^First frost.* Usually 16 Dec\.$/ })).toBeTruthy();
  });

  it('name no usual date when most years had no frost', async () => {
    serve(calm('2026-04-20'), warmer(4));
    render(<FrostSection />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/In 22 of the 30 years there was none before New Year\./));
    const autumn = screen.getByRole('img', { name: /^First frost in autumn in 8 past years/ });
    expect(autumn.getAttribute('aria-label')).not.toContain('Usually');
  });

  it('make do without any frost at all', async () => {
    serve(calm('2026-04-20'), warmer(30));
    render(<FrostSection />, { wrapper: MemoryRouter });
    const never = /^There was none (after|before) New Year in any of the 30 years\.$/;
    expect(await screen.findAllByText(never)).toHaveLength(2);
  });

  it('start as the dates that the plan goes by, so that the switch alone moves no crop', async () => {
    serve(calm('2026-04-20'));
    const { result: plan } = renderHook(() => useFrostDates(2026));
    render(<FrostSection />, { wrapper: MemoryRouter });
    await waitFor(() => expect(plan.current.source).toBe('computed'));
    const { lastGrassSafe, firstSafe } = plan.current;
    fireEvent.click(await screen.findByLabelText('Use my own dates'));
    await screen.findByLabelText('No frost after');
    await waitFor(() => expect(plan.current.source).toBe('override'));
    expect(plan.current).toMatchObject({ lastGrassSafe, firstSafe });
  });

  it('keep the user’s own dates when the kind of plot changes', async () => {
    serve(calm('2026-04-20'));
    render(<FrostSection />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByLabelText('Use my own dates'));
    const field = await screen.findByLabelText('No frost after');
    fireEvent.change(field, { target: { value: '2026-05-12' } });
    await screen.findByText(/^You said 12 May\./);
    fireEvent.click(screen.getByLabelText('Frost pocket'));
    await screen.findByText(/Frost ends 12 days later/);
    expect(screen.getByText(/^You said 12 May\./)).toBeTruthy();
  });
});

describe('the thermometer', () => {
  const dayField = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

  it('teaches from the fourth cold reading on, and can be corrected', async () => {
    serve(calm('2026-04-20'));
    const [plot] = await db.plots.toArray();
    const read = (date: string, since: string, minC: number) =>
      repo.add('coldReadings', { plotId: plot?.id ?? '', date, since, minC, areaMinC: 1 });
    await read('2026-03-08', '2026-03-01', -1);
    await read('2026-03-15', '2026-03-08', -1);
    await read('2026-03-22', '2026-03-15', -1);
    render(<ThermometerScreen />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/So far 3 of 4 count\.$/)).toBeTruthy();
    expect(dayField('Read on').value).toBe('2026-04-20');
    expect(dayField('Last reset before that').value).toBe('2026-03-22');

    // The weather of the test covers a week.
    fireEvent.change(dayField('Last reset before that'), { target: { value: '2026-04-18' } });
    await waitFor(() => expect(weatherService.store.getState().days.length).toBeGreaterThan(7));
    fireEvent.click(screen.getByText('Save the reading'));
    expect(await screen.findByText(/^Your plot gets about 2\s°C colder than the/)).toBeTruthy();
    expect(screen.getByText(/“Frost pocket”/)).toBeTruthy();
    expect(screen.getByText('Change a reading')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Remove the reading of Sun 8 Mar'));
    expect(await screen.findByText(/So far 3 of 4 count\.$/)).toBeTruthy();
  });

  it('says so when it does not go as far as the readings', async () => {
    serve(calm('2026-04-20'));
    const [plot] = await db.plots.toArray();
    for (const day of ['05', '12', '19', '26']) {
      const date = `2026-02-${day}`;
      const reading = { plotId: plot?.id ?? '', date, since: '2026-02-01', minC: 6, areaMinC: 1 };
      await repo.add('coldReadings', reading);
    }
    render(<ThermometerScreen />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/say more: they were 5\s°C warmer/)).toBeTruthy();
    expect(screen.getByText(/goes no further than 2\s°C warmer/)).toBeTruthy();
    expect(screen.queryByText(/That is the middle/)).toBeNull();
  });

  it('takes no reading from before the thermometer was reset', async () => {
    serve(calm('2026-04-20'));
    render(<ThermometerScreen />, { wrapper: MemoryRouter });
    await screen.findByText('Add a reading');
    fireEvent.change(dayField('Last reset before that'), { target: { value: '2026-04-20' } });
    expect((await screen.findByRole('alert')).textContent).toBe('Choose a day before the reading.');
    expect(screen.getByText<HTMLButtonElement>('Save the reading').disabled).toBe(true);
  });
});
