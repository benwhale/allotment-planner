import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { aPlot, testDb } from '@/test/db';
import { shared } from './live';

afterEach(() => {
  vi.useRealTimers();
});

/** The error that a hook throws while rendering, as an error boundary would see it. */
function failing<T>(hook: () => T) {
  return renderHook(() => {
    try {
      return { value: hook() };
    } catch (error) {
      return { error };
    }
  });
}

describe('shared', () => {
  it('asks once for everyone, and again when the answer changes', async () => {
    const { db, repo } = testDb();
    await db.open();
    const query = vi.fn(async () => (await db.plots.toArray()).map((p) => p.name));
    const usePlotNames = shared(query);
    const first = renderHook(usePlotNames);
    const second = renderHook(usePlotNames);
    expect(first.result.current).toBeUndefined();
    await waitFor(() => expect(first.result.current).toEqual([]));
    expect(second.result.current).toBe(first.result.current);
    expect(query).toHaveBeenCalledTimes(1);

    await act(() => repo.add('plots', aPlot({ name: 'Here' })));
    await waitFor(() => expect(second.result.current).toEqual(['Here']));
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('keeps the answer from one screen to the next, but not for long', async () => {
    const { db } = testDb();
    await db.open();
    const query = vi.fn(() => db.plots.count());
    const useCount = shared(query);
    const first = renderHook(useCount);
    await waitFor(() => expect(first.result.current).toBe(0));

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    first.unmount();
    vi.advanceTimersByTime(5000);
    const second = renderHook(useCount);
    expect(second.result.current).toBe(0);
    vi.advanceTimersByTime(60_000);
    expect(second.result.current).toBe(0);
    expect(query).toHaveBeenCalledTimes(1);

    second.unmount();
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
    const third = renderHook(useCount);
    expect(third.result.current).toBeUndefined();
    await waitFor(() => expect(third.result.current).toBe(0));
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('throws where it is used when the query fails, and starts afresh on a second try', async () => {
    const query = vi.fn().mockRejectedValueOnce(new Error('Broken')).mockResolvedValue('Mended');
    const useAnswer = shared(query);
    const first = failing(useAnswer);
    await waitFor(() => expect(first.result.current.error).toEqual(new Error('Broken')));
    first.unmount();
    await new Promise((done) => setTimeout(done));
    const second = failing(useAnswer);
    await waitFor(() => expect(second.result.current).toEqual({ value: 'Mended' }));
  });
});
