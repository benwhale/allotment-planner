import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type TakeBack, useHeld } from './use-held';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setUp() {
  const { result, rerender } = renderHook((day: string) => useHeld(day), {
    initialProps: 'morning',
  });
  const takeBack = vi.fn<TakeBack>(async () => {});
  return {
    shown: () => result.current[0],
    ticks: () => result.current[1],
    /** What the database says next. */
    changeTo: (day: string) => rerender(day),
    tick: (...ids: string[]) =>
      act(async () => result.current[1].tick(ids, Promise.resolve(takeBack))),
    untick: (id: string) => act(async () => result.current[1].untick(id)),
    takeBack,
    wait: (ms: number) => act(async () => vi.advanceTimersByTime(ms)),
  };
}

describe('a day with something ticked off', () => {
  it('stands still for a moment, so that the next tick finds its row', async () => {
    const { shown, ticks, changeTo, tick, wait } = setUp();
    await tick('beans');
    changeTo('morning without beans');
    expect(shown()).toBe('morning');
    expect(ticks().isTicked('beans')).toBe(true);
    expect(ticks().isTicked('peas')).toBe(false);

    // Each tick starts the moment anew.
    await wait(1500);
    await tick('peas');
    await wait(1500);
    expect(shown()).toBe('morning');
    expect(ticks().isTicked('beans')).toBe(true);
    await wait(500);
    expect(shown()).toBe('morning without beans');
    expect(ticks().isTicked('beans')).toBe(false);
  });

  it('takes back the one that is unticked, and no other', async () => {
    const { shown, ticks, tick, untick, takeBack } = setUp();
    await tick('beans', 'peas');
    await untick('peas');
    expect(takeBack.mock.calls).toEqual([['peas']]);
    expect(ticks().isTicked('peas')).toBe(false);
    expect(ticks().isTicked('beans')).toBe(true);
    expect(shown()).toBe('morning');
  });

  it('shows what is true again at once after an undo', async () => {
    const { shown, ticks, changeTo, tick } = setUp();
    await tick('beans');
    changeTo('morning, once more');
    act(() => ticks().letGo());
    expect(shown()).toBe('morning, once more');
    expect(ticks().isTicked('beans')).toBe(false);
  });

  it('drops a tick that could not be saved, and lets the shell say so', async () => {
    const { ticks } = setUp();
    const heard = vi.fn((event: PromiseRejectionEvent | Error) => event);
    process.once('unhandledRejection', heard);
    await act(async () => ticks().tick(['beans'], Promise.reject(new Error('Full'))));
    expect(ticks().isTicked('beans')).toBe(false);
    vi.useRealTimers();
    await vi.waitFor(() => expect(heard).toHaveBeenCalled());
  });
});
