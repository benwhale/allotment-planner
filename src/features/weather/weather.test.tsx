import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { weatherService } from '@/services/weather';
import { aPlot } from '@/test/db';
import { archiveReply, forecastReply } from '@/test/weather';
import { FrostSection } from './FrostSection';
import { WeatherSection } from './WeatherSection';

const reply = (body: unknown) => new Response(JSON.stringify(body));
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
    expect(
      await screen.findByText(
        'The weather service is busy. There is no weather yet. Next try at 12:00.',
      ),
    ).toBeTruthy();
  });

  it('promises no time while the phone has no connection', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    render(<WeatherSection />);
    expect(await screen.findByText('No connection. There is no weather yet.')).toBeTruthy();
  });
});

describe('the frost dates in Settings', () => {
  it('are typical ones while the 30 years cannot be had', async () => {
    serve(calm('2026-04-20'), () => refused(500));
    render(<FrostSection />);
    expect(await screen.findByText(/^30 years of local weather have not loaded yet/)).toBeTruthy();
    expect(screen.getByText(/^Usually about 25 Apr, and safe from about 15 May\./)).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('say what a sheltered plot changes', async () => {
    serve(calm('2026-04-20'));
    render(<FrostSection />);
    fireEvent.click(await screen.findByLabelText('Sheltered'));
    const effect = /Frost ends 6 days earlier and starts 6 days later, and nights count as 1 °C w/;
    expect(await screen.findByText(effect)).toBeTruthy();
  });

  it('are those of the next year once this spring is over', async () => {
    vi.setSystemTime(Date.UTC(2026, 6, 1, 9));
    serve(calm('2026-07-01'));
    render(<FrostSection />);
    fireEvent.click(await screen.findByLabelText('Use my own dates'));
    const field = await screen.findByLabelText<HTMLInputElement>('No frost after');
    expect(field.value).toMatch(/^2027-/);
  });
});
