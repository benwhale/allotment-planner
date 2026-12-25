import { act, renderHook, waitFor } from '@testing-library/react';
import { Dexie } from 'dexie';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { aPlot } from '@/test/db';
import { db, repo } from '.';
import { shared } from './live';

beforeAll(() => db.open());

const plotNames = async () => (await db.plots.toArray()).map((p) => p.name);
const addPlot = (name: string) => repo.add('plots', aPlot({ name }));

/** All that a hook gives from its first render on, with the error it throws, as a boundary sees it. */
function follow<T>(hook: () => T) {
  const seen: unknown[] = [];
  const rendered = renderHook(() => {
    try {
      seen.push(hook());
    } catch (error) {
      seen.push(error);
    }
    return seen.at(-1);
  });
  return { ...rendered, seen };
}

describe('shared', () => {
  it('asks once for everyone, and again when the answer changes', async () => {
    const query = vi.fn(plotNames);
    const usePlotNames = shared(['plots'], query);
    const first = follow(usePlotNames);
    const second = follow(usePlotNames);
    expect(first.result.current).toBeUndefined();
    await waitFor(() => expect(first.result.current).toEqual([]));
    expect(second.result.current).toBe(first.result.current);
    expect(query).toHaveBeenCalledTimes(1);

    await act(() => addPlot('Here'));
    await waitFor(() => expect(second.result.current).toEqual(['Here']));
    expect(query).toHaveBeenCalledTimes(2);

    await act(() => repo.setSetting('calm', true));
    await new Promise((done) => setTimeout(done, 20));
    expect(query, 'after a change elsewhere').toHaveBeenCalledTimes(2);
  });

  it('has the answer in the first render of the next screen, also after a change', async () => {
    const usePlotNames = shared(['plots'], plotNames);
    const before = follow(usePlotNames);
    await waitFor(() => expect(before.result.current).toBeTruthy());
    before.unmount();

    await addPlot('While nobody was looking');
    await new Promise((done) => setTimeout(done, 20));
    const next = follow(usePlotNames);
    expect(next.seen).toHaveLength(1);
    expect(next.result.current).toContain('While nobody was looking');
  });

  it('never gives the old answer to who asks right after a change', async () => {
    const usePlotNames = shared(['plots'], plotNames);
    const stays = follow(usePlotNames);
    await waitFor(() => expect(stays.result.current).toBeTruthy());

    await addPlot('A moment ago');
    expect(stays.result.current, 'on the screen that was open').not.toContain('A moment ago');
    const comes = follow(usePlotNames);
    expect(comes.result.current).toBeUndefined();
    await waitFor(() => expect(comes.result.current).toContain('A moment ago'));
    expect(comes.seen.filter(Boolean)).toHaveLength(1);
    expect(stays.seen.slice(1), 'on the screen that was open').not.toContain(undefined);
  });

  it('throws where it is used when the query fails, and starts afresh on a second try', async () => {
    const query = vi.fn().mockRejectedValueOnce(new Error('Broken')).mockResolvedValue('Mended');
    const useAnswer = shared(['plots'], query);
    const first = follow(useAnswer);
    await waitFor(() => expect(first.result.current).toEqual(new Error('Broken')));
    first.unmount();
    const second = follow(useAnswer);
    expect(second.result.current).toBeUndefined();
    await waitFor(() => expect(second.result.current).toBe('Mended'));
  });

  it('fails when the query needs a table that it does not follow', async () => {
    const { result } = follow(shared(['beds'], plotNames));
    await waitFor(() => expect(result.current).toBeInstanceOf(Error));
  });

  it('does a read again that was cut short when the phone put the app away', async () => {
    const query = vi.fn(plotNames);
    const { result } = follow(shared(['plots'], query));
    await waitFor(() => expect(result.current).toBeTruthy());
    query.mockRejectedValueOnce(Object.assign(new Error('Cut short'), { name: 'AbortError' }));
    await act(async () => {
      await addPlot('Just before');
      await new Promise((done) => setTimeout(done, 20));
    });
    expect(result.current).not.toContain('Just before');
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(result.current).toContain('Just before'));
  });

  it('keeps the answer while the browser puts the page away, and reads when it is back', async () => {
    const query = vi.fn(plotNames);
    const { result, seen } = follow(shared(['plots'], query));
    await waitFor(() => expect(result.current).toBeTruthy());
    const before = result.current;
    const comesBack = () =>
      act(async () => {
        Dexie.on.storagemutated.fire({ all: {} } as never);
        await new Promise((done) => setTimeout(done, 20));
      });

    const closed = Object.assign(new Error('Closed'), { name: 'DatabaseClosedError' });
    query.mockRejectedValueOnce(closed);
    await comesBack();
    expect(query).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(before);

    await comesBack();
    expect(query).toHaveBeenCalledTimes(3);
    expect(result.current).not.toBe(before);
    expect(result.current).toEqual(before);
    expect(seen.some((answer) => answer instanceof Error)).toBe(false);
  });
});
