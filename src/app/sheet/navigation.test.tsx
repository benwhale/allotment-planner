import { act, cleanup, renderHook } from '@testing-library/react';
import { HashRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapTarget } from '../extensions';
import { sheetPath, useSheetNavigation } from './navigation';

vi.mock('../registry', () => ({
  extensions: () => ({ mapTools: [{ id: 'date', staysUnderSheets: true }, { id: 'sketch' }] }),
}));

const one: MapTarget = { kind: 'bed', id: '1' };
const two: MapTarget = { kind: 'bed', id: '2' };

/** Starts at an address, as if it had just been typed, and then goes on through the others. */
async function start(...addresses: string[]) {
  window.history.replaceState(null, '', `#${addresses[0]}`);
  const { result } = renderHook(
    () => ({ ...useSheetNavigation(), key: useLocation().key, navigate: useNavigate() }),
    { wrapper: HashRouter },
  );
  for (const address of addresses.slice(1)) act(() => void result.current.navigate(address));
  const first = window.history.state.idx - addresses.length + 1;
  return {
    /** What is on the screen: it offers the moves, and knows its entry of the history. */
    screen: () => result.current,
    /** Makes moves, and waits until the browser has gone wherever they lead. */
    async go(...moves: (() => void)[]) {
      await act(async () => {
        for (const move of moves) move();
        await new Promise((resolve) => setTimeout(resolve, 30));
      });
    },
    /** The address, and how many entries are underneath it. */
    now: () => [window.location.hash.slice(1), window.history.state.idx - first],
  };
}

// A browser takes a moment to go back. happy-dom is there before the next line runs.
beforeEach(() => {
  const go = window.history.go.bind(window.history);
  vi.spyOn(window.history, 'go').mockImplementation((steps) => void setTimeout(go, 5, steps));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('closes an open action and its sheet in one go', async () => {
  const { screen, go, now } = await start('/today', '/plot');
  await go(() => screen().open(one));
  expect(now()).toEqual(['/plot/bed/1', 2]);
  await go(() => screen().openAction(screen().key, one, 'plant'));
  expect(now()).toEqual(['/plot/bed/1?do=plant', 3]);
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 1]);
});

it('takes the place of the first entry when the plot is not underneath', async () => {
  const { screen, go, now } = await start('/today');
  await go(() => screen().open(one));
  await go(() => screen().openAction(screen().key, one, 'plant'));
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 1]);
});

it('shows something else in place of an open action', async () => {
  const { screen, go, now } = await start('/plot');
  await go(() => screen().open(one));
  await go(() => screen().openAction(screen().key, one, 'plant'));
  await go(() => screen().open(two, 'water'));
  expect(now()).toEqual(['/plot/bed/2?do=water', 1]);
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 0]);
});

it('puts the choices of an action on top of their own sheet, so that Back returns to it', async () => {
  const { screen, go, now } = await start('/today', '/plot');
  await go(() => screen().open(one));
  await go(() => screen().open(one, 'water'));
  expect(now()).toEqual(['/plot/bed/1?do=water', 3]);
  // Those of another action take their place.
  await go(() => screen().open(one, 'plant'));
  expect(now()).toEqual(['/plot/bed/1?do=plant', 3]);
  await go(() => window.history.back());
  expect(now()).toEqual(['/plot/bed/1', 2]);
  // Closing takes away both.
  await go(() => screen().open(one, 'water'));
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 1]);
});

it('counts taps that come faster than the screen once', async () => {
  const { screen, go, now } = await start('/today', '/plot');
  const plot = screen();
  await go(
    () => plot.open(one),
    () => plot.open(one),
  );
  expect(now()).toEqual(['/plot/bed/1', 2]);
  const sheet = screen();
  await go(
    () => sheet.openAction(sheet.key, one, 'plant'),
    () => sheet.openAction(sheet.key, one, 'plant'),
  );
  expect(now()).toEqual(['/plot/bed/1?do=plant', 3]);
  const action = screen();
  await go(
    () => action.closeAction(action.key, one),
    () => action.closeAction(action.key, one),
  );
  expect(now()).toEqual(['/plot/bed/1', 2]);
  await go(
    () => action.close(),
    () => action.close(),
  );
  expect(now()).toEqual(['/plot', 1]);
});

it('lets an action close only what it was opened in', async () => {
  const { screen, go, now } = await start('/today', '/plot');
  await go(() => screen().open(one));
  await go(() => screen().openAction(screen().key, one, 'plant'));
  const done = (
    (key) => () =>
      screen().closeAction(key, one)
  )(screen().key);

  await go(() => window.history.back());
  await go(() => screen().openAction(screen().key, one, 'plant'));
  await go(done);
  expect(now()).toEqual(['/plot/bed/1?do=plant', 3]);
  await go(() => screen().open(two));
  await go(done);
  expect(now()).toEqual(['/plot/bed/2', 2]);
  await go(() => screen().close());
  await go(done);
  expect(now()).toEqual(['/plot', 1]);
});

it('leaves something that was deleted while the browser is still going back', async () => {
  const { screen, go, now } = await start('/today', '/plot');
  await go(() => screen().open(one));
  await go(() => screen().openAction(screen().key, one, 'remove'));
  const { key, closeAction, closeIfAt } = screen();
  await go(
    () => closeAction(key, one),
    () => closeIfAt(one),
  );
  expect(now()).toEqual(['/plot', 1]);
  await go(() => screen().open(two));
  await go(() => closeIfAt(one));
  expect(now()).toEqual(['/plot/bed/2', 2]);
});

it('goes from an action to its own sheet, whatever took its place meanwhile', async () => {
  const { screen, go, now } = await start('/plot');
  // As after opening bed 1 and an action, Back, choosing another action in a menu, and Forward.
  await go(() => screen().open(one, 'water'));
  await go(() => screen().openAction(screen().key, one, 'plant'));
  expect(now()).toEqual(['/plot/bed/1?do=plant', 2]);
  await go(() => screen().closeAction(screen().key, one));
  expect(now()).toEqual(['/plot/bed/1', 1]);
  // The same with another bed.
  await go(() => screen().openAction(screen().key, two, 'plant'));
  await go(() => screen().closeAction(screen().key, two));
  expect(now()).toEqual(['/plot/bed/2', 1]);
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 0]);
});

it('copes with an address that was typed', async () => {
  const { screen, go, now } = await start('/plot/bed/1/?do=plant');
  await go(() => screen().closeAction(screen().key, one));
  expect(now()).toEqual(['/plot/bed/1', 0]);
  await go(() => screen().openAction(screen().key, one, 'plant'));
  expect(now()).toEqual(['/plot/bed/1?do=plant', 1]);
  await go(() => screen().close());
  expect(now()).toEqual(['/plot', 0]);
});

it('does not wait for ever when there is nothing to go back to', async () => {
  const { screen, go, now } = await start('/plot/bed/1?do=plant');
  const { state } = window.history;
  window.history.replaceState({ ...state, usr: { depth: 2, onPlot: true } }, '');
  const back = vi.spyOn(window.history, 'go').mockImplementation(() => {});
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const { key, closeAction, close } = screen();
  act(() => closeAction(key, one));
  act(() => void vi.advanceTimersByTime(1000));
  expect(now()[0]).toBe('/plot/bed/1');
  act(() => close());
  act(() => void vi.advanceTimersByTime(1000));
  expect(now()[0]).toBe('/plot');
  back.mockRestore();
  vi.useRealTimers();
  await go(() => screen().open(two));
  expect(now()[0]).toBe('/plot/bed/2');
});

it('gives everything on the map an address', () => {
  expect(sheetPath({ kind: 'bed', id: 'a/b' })).toBe('/plot/bed/a%2Fb');
  expect(sheetPath({ kind: 'tree', id: '1' }, 'water')).toBe('/plot/tree/1?do=water');
});

describe('a sheet about the plot as a whole', () => {
  it('is closed by Back, and leaves nothing to go back through when it is closed otherwise', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().open('view'));
    expect(now()).toEqual(['/plot?sheet=view', 2]);
    await go(() => window.history.back());
    expect(now()).toEqual(['/plot', 1]);
    await go(() => screen().open('view'));
    await go(
      () => screen().closeIfAt('view'),
      () => screen().closeIfAt('view'),
    );
    expect(now()).toEqual(['/plot', 1]);
  });

  it('takes the place of what is open, and what is tapped takes its place', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().open('view'));
    await go(() => screen().open(one));
    expect(now()).toEqual(['/plot/bed/1', 2]);
    await go(() => screen().openAction(screen().key, one, 'plant'));
    await go(() => screen().open('view'));
    expect(now()).toEqual(['/plot?sheet=view', 2]);
    await go(() => screen().open(two, 'water'));
    expect(now()).toEqual(['/plot/bed/2?do=water', 2]);
    // What was meant for the one leaves the other alone.
    await go(() => screen().closeIfAt('view'));
    expect(now()).toEqual(['/plot/bed/2?do=water', 2]);
    await go(() => screen().close());
    expect(now()).toEqual(['/plot', 1]);
  });

  it('can be closed when its address was typed', async () => {
    const { screen, go, now } = await start('/plot?sheet=view');
    await go(() => screen().closeIfAt('view'));
    expect(now()).toEqual(['/plot', 0]);
  });
});

describe('a tool that stays on under sheets', () => {
  it('is left by Back, and by its own button without a trace', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().openTool('date'));
    expect(now()).toEqual(['/plot?tool=date', 2]);
    await go(() => window.history.back());
    expect(now()).toEqual(['/plot', 1]);
    await go(
      () => screen().openTool('date'),
      () => screen().openTool('date'),
    );
    expect(now()).toEqual(['/plot?tool=date', 2]);
    await go(
      () => screen().leaveTool(),
      () => screen().leaveTool(),
    );
    expect(now()).toEqual(['/plot', 1]);
  });

  it('is still on with a sheet over it, and after that', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().openTool('date'));
    await go(() => screen().open(one));
    expect(now()).toEqual(['/plot/bed/1?tool=date', 3]);
    await go(() => screen().open(two));
    expect(now()).toEqual(['/plot/bed/2?tool=date', 3]);
    await go(() => screen().openAction(screen().key, two, 'plant'));
    expect(now()).toEqual(['/plot/bed/2?tool=date&do=plant', 4]);
    await go(() => screen().closeAction(screen().key, two));
    expect(now()).toEqual(['/plot/bed/2?tool=date', 3]);
    await go(() => screen().close());
    expect(now()).toEqual(['/plot?tool=date', 2]);
    await go(() => screen().open('view'));
    expect(now()).toEqual(['/plot?tool=date&sheet=view', 3]);
    await go(() => window.history.back());
    await go(() => window.history.back());
    expect(now()).toEqual(['/plot', 1]);
  });

  it('goes in under the sheet that is open, so that Back closes that first', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().open(one));
    await go(() => screen().openAction(screen().key, one, 'water'));
    await go(() => screen().openTool('date'));
    expect(now()).toEqual(['/plot/bed/1?tool=date', 3]);
    await go(() => window.history.back());
    expect(now()).toEqual(['/plot?tool=date', 2]);
    await go(() => window.history.back());
    expect(now()).toEqual(['/plot', 1]);
  });

  it('takes the sheets over it along when it is left', async () => {
    const { screen, go, now } = await start('/today', '/plot');
    await go(() => screen().openTool('date'));
    await go(() => screen().open(one));
    await go(() => screen().openAction(screen().key, one, 'plant'));
    await go(() => screen().leaveTool());
    expect(now()).toEqual(['/plot', 1]);
  });

  it('can be left when its address was typed, or when a sheet of another page led to it', async () => {
    const typed = await start('/plot?tool=date');
    await typed.go(() => typed.screen().leaveTool());
    expect(typed.now()).toEqual(['/plot', 0]);

    const onSheet = await start('/plot/bed/1?tool=date');
    await onSheet.go(() => onSheet.screen().close());
    expect(onSheet.now()).toEqual(['/plot?tool=date', 0]);
    await onSheet.go(() => onSheet.screen().open(two));
    await onSheet.go(() => onSheet.screen().leaveTool());
    expect(onSheet.now()).toEqual(['/plot', 0]);

    const elsewhere = await start('/today');
    await elsewhere.go(() => elsewhere.screen().open(one));
    await elsewhere.go(() => elsewhere.screen().openTool('date'));
    expect(elsewhere.now()).toEqual(['/plot/bed/1?tool=date', 2]);
    await elsewhere.go(() => elsewhere.screen().leaveTool());
    expect(elsewhere.now()).toEqual(['/plot', 1]);
  });

  it('is only for those that ask for it: another one makes way for a sheet', async () => {
    const { screen, go, now } = await start('/plot', '/plot?tool=sketch');
    await go(() => screen().open(one));
    expect(now()).toEqual(['/plot/bed/1', 2]);
  });
});
