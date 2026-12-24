import { describe, expect, it } from 'vitest';
import type { Shape } from '../domain/types';
import { createMapStore } from './store';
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
    store.getState().setInsets('sheet', { bottom: 300 });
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
    getState().setInsets('sheet', { bottom: 120 });
    getState().setInsets('scrubber', { bottom: 60, top: 10 });
    expect(getState().insets).toEqual({ top: 10, right: 0, bottom: 120, left: 0 });
    getState().setInsets('sheet', null);
    expect(getState().insets.bottom).toBe(60);
    getState().setInsets('scrubber', null);
    expect(getState().insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('does not move a map the user has placed when a sheet opens, unless the selection is covered', () => {
    const { getState } = ready();
    getState().zoomBy(3);
    const { camera } = getState();
    getState().setInsets('sheet', { bottom: 300 });
    expect(getState().camera).toBe(camera);

    const at = getState().toWorld({ x: 195, y: 500 });
    const bed: Shape = { type: 'circle', cx: Math.round(at.x), cy: Math.round(at.y), r: 20 };
    getState().reveal(bed);
    expect(getState().camera).not.toBe(camera);
    expect(getState().toScreen(at).y).toBeLessThan(300);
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
