import { describe, expect, it } from 'vitest';
import type { Shape } from '../domain/types';
import { createMapStore, isForLooking, shownLayerId } from './store';
import { fitCamera } from './view';

const plot = { widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } };

function ready() {
  const store = createMapStore();
  store.getState().setPlot(plot);
  store.getState().setViewport(390, 600);
  return store;
}
const fitOf = (store: ReturnType<typeof ready>) => fitCamera(store.getState());

describe('map store', () => {
  it('shows the whole plot as soon as it knows the plot and the screen, in either order', () => {
    const store = createMapStore();
    store.getState().setViewport(390, 600);
    store.getState().setPlot(plot);
    expect(store.getState().camera).toEqual(ready().getState().camera);
    expect(store.getState().camera).toEqual(fitOf(store));
  });

  it('stays fitted while the screen changes, until the user moves the map', () => {
    const store = ready();
    store.getState().setViewport(800, 500);
    expect(store.getState().camera).toEqual(fitOf(store));

    store.getState().zoomBy(2);
    const { zoom } = store.getState().camera;
    const middle = store.getState().centre();
    store.getState().setViewport(500, 700);
    expect(store.getState().camera.zoom).toBe(zoom);
    expect(store.getState().centre().x).toBeCloseTo(middle.x);
    expect(store.getState().centre().y).toBeCloseTo(middle.y);

    store.getState().fit();
    expect(store.getState().camera).toEqual(fitOf(store));
  });

  it('zooms about the middle of what can be seen, and adds up quick presses', () => {
    const store = ready();
    store.getState().setTurn(90);
    store.getState().setInsets('sheet', { bottom: 300 }, null);
    const middle = store.getState().centre();
    const before = store.getState().camera.zoom;
    store.getState().zoomBy(1.5);
    store.getState().zoomBy(1.5);
    expect(store.getState().camera.zoom).toBeCloseTo(before * 2.25);
    expect(store.getState().centre().x).toBeCloseTo(middle.x);
    expect(store.getState().centre().y).toBeCloseTo(middle.y);
  });

  it('keeps the largest inset on each edge, by owner', () => {
    const { getState } = ready();
    getState().setInsets('sheet', { bottom: 120 }, null);
    getState().setInsets('scrubber', { bottom: 60, top: 10 });
    expect(getState().insets).toEqual({ top: 10, right: 0, bottom: 120, left: 0 });
    getState().setInsets('sheet', null);
    expect(getState().insets.bottom).toBe(60);
    getState().setInsets('scrubber', null);
    expect(getState().insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('fits the plot clear of what is covered at home, whatever is covered for now', () => {
    const { getState } = ready();
    getState().setInsets('controls', { left: 110, right: 60 });
    const home = getState().camera;
    getState().setInsets('controls', { bottom: 60 }, { left: 110, right: 60 });
    expect(getState().insets).toEqual({ top: 0, right: 0, bottom: 60, left: 0 });
    expect(getState().camera).toEqual(home);
    // The button goes by what is covered now.
    getState().fit();
    expect(getState().camera.zoom).toBeGreaterThan(home.zoom);
    getState().goHome();
    getState().setInsets('controls', { bottom: 60 });
    expect(getState().camera.zoom).toBeGreaterThan(home.zoom);
    getState().setInsets('controls', null);
    expect(getState().homeInsetsByOwner).toEqual({});
  });

  it('does not move a map the user has placed when a sheet opens, unless the selection is covered', () => {
    const { getState } = ready();
    getState().zoomBy(3);
    const { camera } = getState();
    getState().setInsets('sheet', { bottom: 300 }, null);
    expect(getState().camera).toBe(camera);

    const at = getState().toWorld({ x: 195, y: 500 });
    const bed: Shape = { type: 'circle', cx: Math.round(at.x), cy: Math.round(at.y), r: 20 };
    getState().reveal(bed);
    expect(getState().camera).not.toBe(camera);
    expect(getState().toScreen(at).y).toBeLessThan(300);
  });

  it('keeps the plot at its size while the sheet is open, and puts it back when it closes', () => {
    const { getState } = ready();
    getState().setTurn(90); // now its height fills the screen
    getState().setInsets('controls', { bottom: 60 });
    const home = getState().camera;
    getState().setInsets('sheet', { bottom: 300 }, null);
    expect(getState().camera).toEqual(home);

    // What is chosen is under the sheet, so the map moves aside for it, but no further.
    const chosen: Shape = { type: 'rect', x: 1100, y: 0, w: 300, h: 120 };
    getState().reveal(chosen);
    expect(getState().camera.zoom).toBe(home.zoom);
    expect(getState().camera.y).toBeGreaterThan(home.y);
    expect(getState().toScreen({ x: 1400, y: 60 }).y).toBeLessThanOrEqual(300);

    getState().setInsets('sheet', { bottom: 0 }, null);
    expect(getState().camera).toEqual(home);
  });

  it('does the same for a panel that takes some of the width beside the map', () => {
    const { getState } = ready();
    getState().setViewport(1100, 700);
    const home = getState().camera;
    getState().setViewport(716, 700, 384);
    expect(getState().camera).toEqual(home);
    // What is chosen is where the panel is now, so the map moves aside for it, at the same size.
    const bed: Shape = { type: 'rect', x: 1300, y: 300, w: 120, h: 200 };
    getState().reveal(bed);
    expect(getState().camera.zoom).toBe(home.zoom);
    expect(getState().toScreen({ x: 1420, y: 500 }).x).toBeLessThanOrEqual(716);
    getState().setViewport(1100, 700, 0);
    expect(getState().camera).toEqual(home);
    // The button shows all of it in the part that is left.
    getState().setViewport(716, 700, 384);
    getState().fit();
    expect(getState().camera).toEqual(fitOf({ getState } as ReturnType<typeof ready>));
  });

  it('leaves a map that the user has placed where it is when a panel opens or closes', () => {
    const { getState } = ready();
    getState().setViewport(1100, 700);
    getState().zoomBy(2);
    const placed = getState().camera;
    getState().setViewport(716, 700, 384);
    expect(getState().camera).toBe(placed);
    getState().setViewport(1100, 700);
    expect(getState().camera).toBe(placed);
  });

  it('shows the whole plot above the sheet when that is asked for', () => {
    const { getState } = ready();
    getState().setTurn(90);
    const home = getState().camera;
    getState().setInsets('sheet', { bottom: 300 }, null);
    getState().fit();
    expect(getState().camera.zoom).toBeLessThan(home.zoom * 0.7);
    expect(getState().toScreen({ x: 1500, y: 0 }).y).toBeLessThanOrEqual(300);
    getState().goHome();
    expect(getState().camera).toEqual(home);
  });

  it('keeps the whole plot in sight while the way it is shown is chosen', () => {
    const store = ready();
    store.getState().setTurn(90);
    const home = store.getState().camera;
    store.getState().setShowsWhole(true);
    store.getState().setInsets('sheet', { bottom: 300 }, null);
    expect(store.getState().camera).toEqual(fitOf(store));
    expect(store.getState().camera.zoom).toBeLessThan(home.zoom);
    store.getState().setTurn(180);
    expect(store.getState().camera).toEqual(fitOf(store));
    store.getState().setTurn(90);
    // The sheet tells that it has gone a moment later. The plot is on its way back by then.
    store.getState().setShowsWhole(false);
    expect(store.getState().camera).toEqual(home);
    store.getState().setInsets('sheet', null);
    expect(store.getState().camera).toEqual(home);

    // Beside a panel as well.
    store.getState().setViewport(1200, 600);
    store.getState().setTurn(0);
    store.getState().setShowsWhole(true);
    store.getState().setViewport(800, 600, 400);
    expect(store.getState().camera).toEqual(fitOf(store));
  });

  it('leaves a map that the user has moved where it is meanwhile', () => {
    const store = ready();
    store.getState().zoomBy(3);
    const { camera } = store.getState();
    store.getState().setShowsWhole(true);
    store.getState().setInsets('sheet', { bottom: 300 }, null);
    expect(store.getState().camera).toBe(camera);
    store.getState().setShowsWhole(false);
    store.getState().setInsets('sheet', null);
    expect(store.getState().camera).toBe(camera);
  });

  it('goes along with what a finger carries, which is not the user moving the map', () => {
    const store = ready();
    const { getState } = store;
    getState().setMode('edit');
    getState().select({ kind: 'bed', id: 'b' });
    getState().reveal({ type: 'rect', x: 0, y: 0, w: 120, h: 120 }, { minZoom: 1 });
    store.setState({ isHeld: true });
    const { x, zoom } = getState().camera;
    getState().panBy(-30, 0);
    expect(getState().camera).toMatchObject({ x: x + 30 / zoom, zoom });
    expect(getState().moves).toBe(0);
    store.setState({ isHeld: false });
    getState().select(null);
    getState().setMode('view');
    expect(getState().camera).toEqual(fitOf(store));
  });

  it('keeps what an action brought close until nothing is selected, or for good if the user moves it', () => {
    const { getState } = ready();
    const home = getState().camera;
    const bed: Shape = { type: 'rect', x: 1100, y: 0, w: 300, h: 120 };
    const plantIn = () => {
      getState().select({ kind: 'bed', id: 'bed-0' });
      getState().setInsets('sheet', { bottom: 300 }, null);
      getState().reveal(bed, { zoom: true });
      expect(getState().camera.zoom).toBeGreaterThan(home.zoom * 1.9);
      return getState().camera.zoom;
    };
    const close = plantIn();
    getState().setTurn(90);
    getState().setTurn(0);
    getState().setViewport(390, 540);
    getState().setInsets('sheet', { bottom: 200 }, null);
    getState().reveal(bed);
    expect(getState().camera.zoom).toBe(close);
    getState().setViewport(390, 600);
    getState().select({ kind: 'bed', id: 'bed-1' });
    expect(getState().camera.zoom).toBe(close);
    getState().select(null);
    expect(getState().camera).toEqual(home);

    plantIn();
    getState().panBy(10, 0);
    // What an action brings close on a map that the user has moved stays as well.
    getState().reveal(bed, { zoom: true });
    const { camera } = getState();
    getState().select(null);
    getState().setInsets('sheet', null);
    expect(getState().camera).toBe(camera);
  });

  it('stays where it is behind a sheet that is all the way up', () => {
    const { getState } = ready();
    const bed: Shape = { type: 'rect', x: 1100, y: 0, w: 300, h: 120 };
    getState().setInsets('sheet', { bottom: 300 }, null);
    getState().reveal(bed, { zoom: true });
    const { camera } = getState();
    getState().setInsets('sheet', { bottom: 640 }, null);
    getState().reveal(bed, { zoom: true });
    getState().reveal(bed);
    expect(getState().camera).toBe(camera);
  });

  it('stays as close as it came to work on something, until editing ends', () => {
    const { getState } = ready();
    const home = getState().camera;
    getState().setMode('edit');
    getState().select({ kind: 'bed', id: 'bed-0' });
    getState().setInsets('sheet', { bottom: 200 }, null);
    getState().reveal({ type: 'rect', x: 1100, y: 600, w: 300, h: 120 }, { minZoom: 0.8 });
    const { camera } = getState();
    expect(camera.zoom).toBeCloseTo(0.8);
    getState().setInsets('sheet', null);
    getState().select(null);
    expect(getState().camera).toBe(camera);
    getState().setMode('view');
    expect(getState().camera).toEqual(home);
  });

  it('shows its layer on any day, but not while the plot is worked on', () => {
    const { getState } = ready();
    getState().setLayer('gaps');
    const now = () => [isForLooking(getState()), shownLayerId(getState())];
    expect(now()).toEqual([true, 'gaps']);
    getState().setTool('sketch');
    expect(now()).toEqual([false, null]);
    getState().setTool('date');
    getState().setMode('date');
    expect(now()).toEqual([true, 'gaps']);
    getState().setTool('edit');
    getState().setMode('edit');
    expect(now()).toEqual([false, null]);
  });

  it('is on today again when the mode for another day ends, whichever way', () => {
    const { getState } = ready();
    for (const next of ['view', 'edit'] as const) {
      getState().setMode('date');
      getState().setDate('2027-09-10');
      getState().setMode('date');
      expect(getState().date).toBe('2027-09-10');
      getState().setMode(next);
      expect([getState().date, getState().drawnDate]).toEqual([null, null]);
    }
    // A day that was set without that mode is nobody else's to take away.
    getState().setMode('view');
    getState().setDate('2027-09-10');
    getState().setMode('edit');
    expect(getState().date).toBe('2027-09-10');
  });

  it('counts what people do to it, and not what it does to show something', () => {
    const { getState } = ready();
    getState().reveal({ type: 'rect', x: 1100, y: 600, w: 300, h: 120 }, { minZoom: 0.8 });
    expect(getState().moves).toBe(0);
    const { zoomBy, panBy, fit, goHome } = getState();
    for (const [i, move] of [() => zoomBy(2), () => panBy(9, 0), fit, goHome].entries()) {
      move();
      expect(getState().moves).toBe(i + 1);
    }
  });

  it('turns about the middle of what is in view, or fits the plot again if it was fitted', () => {
    const { getState } = ready();
    getState().zoomBy(3);
    const [{ zoom }, middle] = [getState().camera, getState().centre()];
    for (const turn of [90, 180, 270, 0] as const) {
      getState().setTurn(turn);
      expect(getState().camera.zoom).toBe(zoom);
      expect(getState().centre().x).toBeCloseTo(middle.x);
      expect(getState().centre().y).toBeCloseTo(middle.y);
    }
    getState().fit();
    getState().setTurn(90);
    expect(getState().camera).toEqual(fitCamera({ ...getState() }));
  });

  it('converts between screen and plot on a turned map', () => {
    const { getState } = ready();
    getState().setTurn(90);
    // Now taller than wide, so it can be larger on a phone.
    expect(getState().camera.zoom).toBeGreaterThan(ready().getState().camera.zoom * 1.4);
    const corner = getState().toScreen({ x: 0, y: 0 });
    const far = getState().toScreen({ x: 1500, y: 0 });
    expect(far.x).toBeCloseTo(corner.x);
    expect(far.y).toBeGreaterThan(corner.y + 500);
    const back = getState().toWorld(far);
    expect(back.x).toBeCloseTo(1500);
    expect(back.y).toBeCloseTo(0);
  });

  it('follows the camera on screen during a gesture', () => {
    const { getState } = ready();
    getState().setLiveCamera(() => ({ x: 10, y: 20, zoom: 2 }));
    expect(getState().toWorld({ x: 4, y: 6 })).toEqual({ x: 12, y: 23 });
    getState().setLiveCamera(null);
    expect(getState().toWorld({ x: 4, y: 6 })).not.toEqual({ x: 12, y: 23 });
  });

  it('knows which drafts only wait for the stored layout', () => {
    const shape: Shape = { type: 'rect', x: 0, y: 0, w: 300, h: 120 };
    const { getState } = ready();
    getState().settleDraft('bed'); // nothing to wait for
    expect(getState().settling).toEqual([]);
    getState().setDraft('bed', shape);
    getState().settleDraft('bed');
    getState().settleDraft('bed');
    expect(getState().settling).toEqual(['bed']);
    getState().setDraft('bed', { ...shape, x: 10 }); // changed again meanwhile
    expect(getState().settling).toEqual([]);
    getState().settleDraft('bed');
    getState().clearDrafts();
    expect(getState()).toMatchObject({ drafts: {}, settling: [] });
  });

  it('holds shapes that are being dragged', () => {
    const { getState } = ready();
    const shape: Shape = { type: 'circle', cx: 1, cy: 1, r: 1 };
    getState().setDraft('a', shape);
    getState().setDraft('b', shape);
    getState().setDraft('a', null);
    expect(getState().drafts).toEqual({ b: shape });
    getState().clearDrafts();
    expect(getState().drafts).toEqual({});
  });
});
