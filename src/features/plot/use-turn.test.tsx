import { act, renderHook } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { useMapStore } from '@/map';
import { turnMap, useTurnThatFits } from './use-turn';

const store = () => useMapStore.getState();
const renderTurn = () => {
  const wrapper = MemoryRouter;
  const { result, unmount } = renderHook(() => [useTurnThatFits(), useNavigate()] as const, {
    wrapper,
  });
  return { unmount, goTo: (path: string) => act(async () => result.current[1](path)) };
};
/** Between a title bar and the tabs, which take 120 px of the screen. */
const turnOnScreen = (width: number, height: number, screenHeight = height + 120) => {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(screenHeight);
  act(() => store().setViewport(width, height));
};

beforeEach(() => {
  localStorage.clear();
  useMapStore.setState(useMapStore.getInitialState(), true);
  store().setPlot({ widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } });
});

describe('useTurnThatFits', () => {
  it('lays a wide plot on its side on a phone, and level when the phone is', () => {
    renderTurn();
    expect(store().turn).toBe(0); // nothing is measured yet
    turnOnScreen(390, 650);
    expect(store().turn).toBe(90);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
  });

  it('lies level again on a tablet held sideways, though that shows it little larger', () => {
    renderTurn();
    turnOnScreen(700, 930);
    expect(store().turn).toBe(90);
    turnOnScreen(760, 700);
    expect(store().turn).toBe(0);
  });

  it('stays as it lies from visit to visit, though there is more room one time than another', () => {
    const visit = (height: number) => {
      turnOnScreen(375, height);
      const { unmount } = renderTurn();
      const { turn } = store();
      unmount();
      return turn;
    };
    // The bars of a browser fold away on one page and are back on the next, and a layer has a key.
    expect([400, 520, 300].map(visit)).toEqual([0, 0, 0]);
    // Laying it on its side would have been worth it, had it opened like that.
    useMapStore.setState({ laid: null });
    expect([520, 300, 400].map(visit)).toEqual([90, 90, 90]);
  });

  it('comes out right when a turned tablet has its new width before its new height', () => {
    renderTurn();
    turnOnScreen(1180, 692);
    expect(store().turn).toBe(0);
    turnOnScreen(820, 692, 820);
    turnOnScreen(820, 1052);
    expect(store().turn).toBe(90);
  });

  it('lies as it lay whatever the height of the key of a layer, on the smallest phone', () => {
    renderTurn();
    for (const [width, screenHeight] of [
      [375, 547],
      [360, 560],
    ] as const) {
      turnOnScreen(width, screenHeight - 120);
      const { turn } = store();
      turnOnScreen(width, screenHeight - 120 - 120, screenHeight);
      expect(store().turn).toBe(turn);
    }
  });

  it('comes out right when a turned phone has its new width before its new height', () => {
    renderTurn();
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
    turnOnScreen(390, 260);
    turnOnScreen(390, 650);
    expect(store().turn).toBe(90);
    turnOnScreen(844, 650);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
  });

  it('is worked out again when a folding phone is opened or closed, though it stays upright', () => {
    renderTurn();
    turnOnScreen(344, 700);
    expect(store().turn).toBe(90);
    turnOnScreen(600, 640);
    expect(store().turn).toBe(0);
  });

  it('is worked out again for a plot of another size', () => {
    turnOnScreen(390, 650);
    renderTurn();
    expect(store().turn).toBe(90);
    const tall = { widthCm: 800, heightCm: 1500, extent: { x: 0, y: 0, w: 800, h: 1500 } };
    act(() => store().setPlot(tall));
    expect(store().turn).toBe(0);
  });

  it('keeps the place and the zoom when the phone is turned close up', () => {
    turnOnScreen(390, 650);
    renderTurn();
    act(() => store().zoomBy(4));
    act(() => store().panBy(60, -200));
    const [{ zoom }, middle] = [store().camera, store().centre()];
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
    expect(store().camera.zoom).toBe(zoom);
    expect(store().centre().x).toBeCloseTo(middle.x);
    expect(store().centre().y).toBeCloseTo(middle.y);
  });

  it('goes by the room without the sheet', () => {
    turnOnScreen(390, 650);
    act(() => store().setInsets('sheet', { bottom: 500 }, null));
    renderTurn();
    expect(store().turn).toBe(90);
  });

  it('lies the same way when a tool opens with the map and takes a part of it', () => {
    turnOnScreen(390, 650);
    act(() => store().setInsets('sketch', { top: 64, bottom: 205 }));
    renderTurn();
    expect(store().turn).toBe(90);
  });

  it('lies level while a tool leaves only a low strip of it on a small phone', () => {
    turnOnScreen(390, 510);
    renderTurn();
    expect(store().turn).toBe(90);
    act(() => store().setInsets('sketch', { top: 64, bottom: 205 }));
    expect(store().turn).toBe(0);
    act(() => store().setInsets('sketch', null));
    expect(store().turn).toBe(90);
  });

  it('does not take a panel beside the map for a phone that is held the other way', () => {
    turnOnScreen(928, 690);
    renderTurn();
    act(() => store().setViewport(544, 690, 384));
    expect(store().turn).toBe(0);
    turnOnScreen(928, 690);
    expect(store().turn).toBe(0);
  });

  it('follows the phone while the plot is edited too, and leaves its size for later', () => {
    turnOnScreen(844, 260);
    renderTurn();
    act(() => store().setMode('edit'));
    turnOnScreen(390, 650);
    expect(store().turn).toBe(90);
    // Coming back from it is no reason to turn, whatever room the bars above the map then leave.
    turnOnScreen(390, 400, 770);
    act(() => store().setMode('view'));
    expect(store().turn).toBe(90);

    act(() => store().setMode('edit'));
    const tall = { widthCm: 800, heightCm: 1500, extent: { x: 0, y: 0, w: 800, h: 1500 } };
    act(() => store().setPlot(tall));
    expect(store().turn).toBe(90);
    act(() => store().setMode('view'));
    expect(store().turn).toBe(0);
  });

  it('waits for a finger that holds something, and for a number that is being typed', () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const fields = [document.createElement('input'), document.createElement('input')] as const;
    document.body.append(...fields);
    onTestFinished(() => fields.forEach((field) => void field.remove()));
    const focus = (field: HTMLElement | null) =>
      act(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        field?.focus();
        vi.runAllTimers();
      });
    turnOnScreen(844, 260);
    renderTurn();
    act(() => store().setMode('edit'));

    act(() => useMapStore.setState({ isHeld: true }));
    turnOnScreen(390, 650);
    expect(store().turn).toBe(0);
    act(() => useMapStore.setState({ isHeld: false }));
    expect(store().turn).toBe(90);

    focus(fields[0]);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(90);
    focus(fields[1]); // from one number to the next is not the end of it
    expect(store().turn).toBe(90);
    focus(null);
    expect(store().turn).toBe(0);
  });

  it('waits for a number whose field was entered just now, before any timer has run', () => {
    vi.useFakeTimers();
    onTestFinished(() => void vi.useRealTimers());
    const field = document.createElement('input');
    document.body.append(field);
    onTestFinished(() => field.remove());
    turnOnScreen(390, 650);
    renderTurn();
    act(() => store().setMode('edit'));

    act(() => field.focus());
    turnOnScreen(844, 260);
    expect(store().turn).toBe(90);
    act(() => {
      field.blur();
      vi.runAllTimers();
    });
    expect(store().turn).toBe(0);
  });

  it('waits for the choices of an action, which may lay things out across and down', async () => {
    turnOnScreen(844, 260);
    const { goTo } = renderTurn();
    act(() => store().setMode('edit'));
    await goTo('/plot/bed/1?do=repeat');
    turnOnScreen(390, 650);
    expect(store().turn).toBe(0);
    await goTo('/plot/bed/1');
    expect(store().turn).toBe(90);
  });

  it('goes by the choice that was made on this device, once there is one', () => {
    turnOnScreen(390, 650);
    const { unmount } = renderTurn();
    expect(store().turn).toBe(90);
    act(() => turnMap());
    act(() => turnMap());
    act(() => turnMap());
    expect(store().turn).toBe(0);
    unmount();
    // As when the app is opened again.
    useMapStore.setState({ turn: 0 });
    renderTurn();
    expect(store().turn).toBe(0);
    turnOnScreen(844, 260);
    turnOnScreen(390, 650);
    expect(store().turn).toBe(0);
  });

  it('follows the phone again once it has been turned all the way round', () => {
    turnOnScreen(390, 650);
    renderTurn();
    for (let i = 0; i < 4; i++) act(() => turnMap());
    expect(store().turn).toBe(90);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
    // Held this way, north up is how it lies by itself.
    act(() => turnMap());
    turnOnScreen(390, 650);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(90);
    for (let i = 0; i < 3; i++) act(() => turnMap());
    turnOnScreen(390, 650);
    expect(store().turn).toBe(90);
    turnOnScreen(844, 260);
    expect(store().turn).toBe(0);
  });

  it('turns either way, and comes back the way it went', () => {
    turnOnScreen(390, 650);
    const { unmount } = renderTurn();
    act(() => turnMap('left'));
    expect(store().turn).toBe(0);
    act(() => turnMap('left'));
    expect(store().turn).toBe(270);
    act(() => turnMap('right'));
    act(() => turnMap('right'));
    expect(store().turn).toBe(90);
    // As it lies by itself, so there is nothing to remember.
    expect(localStorage).toHaveLength(0);
    unmount();
  });

  it('works where storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    for (const change of ['setItem', 'removeItem'] as const) {
      vi.spyOn(Storage.prototype, change).mockImplementation(() => {
        throw new Error('blocked');
      });
    }
    turnOnScreen(390, 650);
    renderTurn();
    expect(store().turn).toBe(90);
    act(() => turnMap());
    expect(store().turn).toBe(180);
    for (let i = 0; i < 3; i++) act(() => turnMap());
    expect(store().turn).toBe(90);
    vi.restoreAllMocks();
  });
});
