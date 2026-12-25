import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { HashRouter, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Screen } from '@/app/shell';
import { db, repo } from '@/db';
import type { Bed, New, Planting } from '@/domain/types';
import { useMapStore } from '@/map';
import { aBed, aPlot } from '@/test/db';
import { BedThen, BedThenPeek } from './BedThen';
import { DateMode } from './DateMode';
import { DateStrip } from './DateStrip';
import { DATE_TOOL } from './data';

const today = '2026-12-25';
let plotId = '';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${today}T12:00:00Z`) });
  await act(() => Promise.all(db.tables.map((table) => table.clear())));
  plotId = (await repo.add('plots', aPlot())).result.id;
  window.history.replaceState(null, '', '#/plot');
});
afterEach(() => {
  cleanup();
  act(() => useMapStore.setState({ date: null, mode: 'view' }));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Side by side, 3 m wide and 1.2 m deep. */
async function makeBeds(...beds: Partial<New<Bed>>[]): Promise<string[]> {
  const ids = [];
  for (const [i, over] of beds.entries()) {
    const shape = { type: 'rect', x: i * 320, y: 0, w: 300, h: 120 } as const;
    const bed = aBed(plotId, { name: `Bed ${i + 1}`, shape, ...over });
    ids.push((await repo.add('beds', bed)).result.id);
  }
  return ids;
}

const grow = (bedId: string, cropId: string, over: Partial<New<Planting>>) =>
  repo.add('plantings', {
    plotId,
    bedId,
    cropId,
    methodId: 'direct-sow',
    layout: 'rows',
    seasonYear: 2026,
    plan: {},
    actual: {},
    seed: 1,
    ...over,
  });

/** As on the Plot tab: the strip at all times, and the mode while the address has its tool on. */
function Plot() {
  const isOn = useSearchParams()[0].get('tool') === DATE_TOOL;
  useLayoutEffect(() => {
    if (!isOn) return;
    const { setMode } = useMapStore.getState();
    setMode('date');
    return () => setMode('view');
  }, [isOn]);
  return (
    <Screen title="My plot" fill strip={<DateStrip />}>
      {isOn && <DateMode />}
    </Screen>
  );
}

const shown = () => useMapStore.getState().date;
const title = () => screen.getByRole('heading', { level: 1 }).getAttribute('aria-label');
const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const slider = () => screen.getByRole('slider', { name: 'Date shown on the plot' });
const address = () => window.location.hash.slice(1);

/** Opens the mode, and waits for what it has to say. */
async function open() {
  render(<Plot />, { wrapper: HashRouter });
  press('Today, 25 Dec. Show another date');
  await screen.findByText('Drag the flag, or tap a month.');
}

describe('another date', () => {
  it('starts on today, and is left the same way', async () => {
    await makeBeds({}, {});
    await open();
    expect([address(), title(), shown()]).toEqual(['/plot?tool=date', 'Today, 25 December', null]);
    expect(slider().getAttribute('aria-valuetext')).toBe('Today, 25 December 2026');
    press('Week on');
    expect([title(), shown()]).toEqual(['1 January 2027', '2027-01-01']);
    press('Back to today');
    await waitFor(() => expect(address()).toBe('/plot'));
    expect([shown(), useMapStore.getState().mode]).toEqual([null, 'view']);
    expect(button('Today, 25 Dec. Show another date')).toBeTruthy();
  });

  it('goes week by week and year by year, always by weeks from today', async () => {
    await makeBeds({});
    await open();
    press('Week back');
    expect([title(), shown()]).toEqual(['18 December 2026', '2026-12-18']);
    press('Week on');
    // The map has no day of its own on today.
    expect([title(), shown()]).toEqual(['Today, 25 December', null]);
    expect(screen.getByRole('group', { name: 'Year' }).textContent).toBe('2026');
    press('Year after');
    expect(title()).toBe('24 December 2027');
    expect(slider().getAttribute('aria-valuetext')).toBe('24 December 2027, the plan');
    // Nothing is planned beyond the next year.
    expect([button('Year after').disabled, button('Year before').disabled]).toEqual([true, false]);
    press('Week on');
    expect([title(), button('Week on').disabled]).toEqual(['31 December 2027', true]);
    // The nearest week that is in that year, and not the one on 1 January.
    press('Year before');
    expect([title(), button('Year before').disabled]).toEqual(['Today, 25 December', true]);
  });

  it('goes back to the first year that has something, and as far as there is a plan', async () => {
    const [one = ''] = await makeBeds({});
    await repo.add('amendments', { bedId: one, kind: 'manure', date: '2024-11-20' });
    const on = (day: string) => ({ from: day, to: day });
    await grow(one, 'rhubarb', { seasonYear: 2028, plan: { plantOut: on('2028-03-10') } });
    await open();
    await waitFor(() => {
      press('Year before');
      expect(title()).toMatch(/2024$/);
    });
    expect(button('Year before').disabled).toBe(true);
    for (const _ of [2025, 2026, 2027, 2028]) press('Year after');
    expect(title()).toMatch(/2028$/);
    expect(button('Year after').disabled).toBe(true);
  });

  it('says how many beds are empty, in the plan and in what was logged', async () => {
    const [one = '', two = ''] = await makeBeds({}, {}, {});
    await grow(one, 'parsnip', { actual: { sowDirect: '2026-04-10', clear: '2026-12-01' } });
    await grow(two, 'garlic', { methodId: 'autumn-sets', actual: { plantOut: '2026-10-20' } });
    await open();
    const words = async (day: string) => {
      act(() => useMapStore.getState().setDate(day));
      const heading = screen.getByRole('heading', { level: 1 });
      return heading.parentElement?.querySelector('p')?.textContent;
    };
    expect(await words('2027-01-01')).toBe('2 of 3 beds are empty.');
    expect(await words('2027-11-05')).toBe('Every bed is empty.');
    expect(await words('2026-11-06')).toBe('1 of 3 beds was empty.');
    expect(await words('2026-06-05')).toBe('2 of 3 beds were empty.');
    expect(await words('2026-04-03')).toBe('Nothing was logged then.');
  });

  it('tells a screen reader the day once it has settled', async () => {
    await makeBeds({});
    await open();
    const said = () => document.querySelector('p[aria-live="polite"]')?.textContent;
    vi.useRealTimers();
    await waitFor(() => expect(said()).toBe('Today, 25 December. Drag the flag, or tap a month.'), {
      timeout: 2000,
    });
    press('Week back');
    press('Week back');
    expect(said()).toMatch(/^Today/);
    await waitFor(() => expect(said()).toMatch(/^11 December 2026\. /), { timeout: 2000 });
  });

  it('is left by Escape, but not from under a sheet, which goes first', async () => {
    const [one = ''] = await makeBeds({});
    await open();
    act(() => void window.history.pushState(null, '', `#/plot/bed/${one}?tool=date`));
    act(() => void window.dispatchEvent(new PopStateEvent('popstate')));
    press('Week on');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(address()).toBe(`/plot/bed/${one}?tool=date`);
    act(() => window.history.back());
    await waitFor(() => expect(address()).toBe('/plot?tool=date'));
    expect(title()).toBe('1 January 2027');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(address()).toBe('/plot'));
    expect(shown()).toBeNull();
  });

  it('starts with a pull at the strip as well, and goes along with the finger', async () => {
    await makeBeds({});
    render(<Plot />, { wrapper: HashRouter });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 360 }),
    );
    const flag = screen.getByText('Today, 25 Dec', { selector: ':not(.sr-only)' });
    const paper = flag.closest('.touch-none') as HTMLElement;
    fireEvent.pointerDown(paper, { clientX: 354, isPrimary: true, button: 0 });
    fireEvent.pointerMove(paper, { clientX: 255 });
    expect([address(), shown()]).toEqual(['/plot?tool=date', '2026-09-18']);
    fireEvent.pointerMove(paper, { clientX: 195 });
    fireEvent.pointerUp(paper);
    expect([title(), shown()]).toEqual(['17 July 2026', '2026-07-17']);
  });

  it('gives the map the newest day once it has drawn the last, and the flag never waits', async () => {
    await makeBeds({});
    await open();
    // The date stands still in these tests, and the stopwatch with it.
    let ms = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (ms += 16));
    const frame = () => act(() => new Promise<void>((done) => requestAnimationFrame(() => done())));
    const rest = async () => {
      for (let i = 0; i < 6; i++) await frame();
    };
    const draw = () => act(() => useMapStore.setState({ drawnDate: shown() ?? '2026-12-25' }));
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 360 }),
    );
    const paper = slider().closest('.touch-none') as HTMLElement;
    const flag = () => paper.querySelector('[style*="left"] > :last-child')?.textContent;
    const moveTo = (x: number) => fireEvent.pointerMove(paper, { clientX: x });
    draw();
    fireEvent.pointerDown(paper, { clientX: 354, isPrimary: true, button: 0 });
    moveTo(255);
    await rest();
    expect(shown()).toBe('2026-09-18');
    // The map is still busy with that.
    moveTo(225);
    moveTo(195);
    await rest();
    expect([shown(), flag()]).toEqual(['2026-09-18', 'Logged, 17 Jul']);
    draw();
    await rest();
    expect([shown(), title()]).toEqual(['2026-07-17', '18 September 2026']);
    // Where it is let go counts at once, busy or not.
    moveTo(45);
    expect(shown()).toBe('2026-07-17');
    fireEvent.pointerUp(paper);
    expect([shown(), flag()]).toEqual(['2026-02-13', 'Logged, 13 Feb']);
  });

  it('is over when it is left with the finger still on the flag', async () => {
    await makeBeds({});
    await open();
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ width: 360 }),
    );
    const paper = slider().closest('.touch-none') as HTMLElement;
    fireEvent.pointerDown(paper, { clientX: 354, isPrimary: true, button: 0 });
    fireEvent.pointerMove(paper, { clientX: 255 });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(address()).toBe('/plot'));
    const flag = paper.querySelector('[style*="left"] > :last-child');
    expect(flag?.textContent).toBe('Today, 25 Dec');
    fireEvent.pointerMove(paper, { clientX: 195 });
    fireEvent.pointerUp(paper);
    expect([address(), shown()]).toEqual(['/plot', null]);
  });
});

describe('the sheet of a bed on another day', () => {
  const wrapper = HashRouter;
  const then = async (bedId: string, day: string) => {
    act(() => useMapStore.getState().setDate(day));
    const target = { kind: 'bed', id: bedId } as const;
    const peek = render(<BedThenPeek target={target} />, { wrapper });
    await waitFor(() => expect(peek.container.textContent).not.toBe(''));
    const words = peek.container.textContent;
    peek.unmount();
    const body = render(<BedThen target={target} />, { wrapper });
    await waitFor(() => expect(body.container.querySelector('p, li')).not.toBeNull());
    const rows = within(body.container).queryAllByRole('listitem');
    const lines = rows.map((row) => {
      const parts = [...row.querySelectorAll('*')].filter((el) => el.children.length === 0);
      return parts.map((el) => el.textContent).join(': ');
    });
    if (lines.length === 0) lines.push(body.container.textContent);
    body.unmount();
    return [words, ...lines];
  };

  it('has what stands there, and what comes next', async () => {
    const [one = ''] = await makeBeds({});
    await grow(one, 'garlic', { methodId: 'autumn-sets', actual: { plantOut: '2026-10-20' } });
    const on = (day: string) => ({ from: day, to: day });
    const plan = {
      plantOut: on('2027-07-20'),
      firstHarvest: on('2027-11-05'),
      lastHarvest: on('2028-03-05'),
      clear: on('2028-03-10'),
    };
    await grow(one, 'leek', { methodId: 'indoor-sow', seasonYear: 2027, plan });
    const garlic =
      'Garlic: In the bed from 20 Oct 2026 to about early Jul. Ready to lift from early Jun to early Jul.';
    const leeks =
      'Leek: In the bed from about mid Jul to about early Mar 2028. Ready to lift from early Nov to early Mar.';
    expect(await then(one, '2027-05-07')).toEqual(['Growing garlic.', garlic, leeks]);
    // A week and a half is no gap that anything could use.
    expect(await then(one, '2027-07-09')).toEqual(['Nothing growing.', leeks]);
    expect(await then(one, '2027-08-06')).toEqual(['Growing leeks.', leeks]);
  });

  it('has the trees that stand in it, and the nothing that there is', async () => {
    const [one = '', two = ''] = await makeBeds({}, {});
    await repo.add('trees', {
      plotId,
      name: 'Apple',
      cropId: 'apple',
      x: 150,
      y: 60,
      canopyRadiusCm: 100,
      heightCm: 350,
      evergreen: false,
    });
    expect(await then(one, '2027-05-07')).toEqual([
      'Growing apples.',
      'Apple: Ready to pick from mid Aug to late Oct.',
    ]);
    expect(await then(two, '2027-05-07')).toEqual([
      'Free, and nothing is planned.',
      'Nothing is growing here, and nothing is planned for the year after.',
    ]);
  });
});
