import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapLayer } from '@/app/extensions';
import { useMapStore } from '@/map';
import { LayerKey } from './LayerKey';
import { MapControls, scaleRoom } from './MapControls';
import { ViewSheet } from './ViewSheet';

let strip = { px: 0, isHidden: false };
vi.mock('@/app/shell', async (original) => ({
  ...(await original<typeof import('@/app/shell')>()),
  useStrip: () => strip,
}));

const store = () => useMapStore.getState();
/** A map between a title bar and the tabs, which take 120 px of the screen, and beside a panel. */
const showMap = (width: number, height: number, panelPx = 0) => {
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(width + panelPx);
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height + 120);
  act(() => store().setViewport(width, height, panelPx));
};

beforeEach(() => {
  strip = { px: 0, isHidden: false };
  localStorage.clear();
  useMapStore.setState(useMapStore.getInitialState(), true);
  store().setPlot({ widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } });
});

describe('MapControls', () => {
  const controls = (coveredPx = 0) => (
    <MapControls northBearingDeg={0} unit="m" coveredPx={coveredPx} />
  );

  it('keeps the plot clear of the controls: above them on a phone, between them on a wide map', () => {
    showMap(390, 650);
    render(controls());
    expect(store().insets).toMatchObject({ left: 0, right: 0 });
    expect(store().insets.bottom).toBeGreaterThanOrEqual(48);
    showMap(1200, 650);
    expect(store().insets.bottom).toBe(0);
    expect(store().insets.left).toBeGreaterThan(48);
    expect(store().insets.right).toBeGreaterThanOrEqual(48);
  });

  it('stays in its row on an upright phone, however little the key of a layer leaves', () => {
    showMap(390, 480);
    render(controls());
    const { insets } = store();
    act(() => store().setViewport(390, 360));
    expect(store().insets).toEqual(insets);
  });

  it('rides on the sheet without making the plot smaller, and leaves no trace', () => {
    showMap(390, 650);
    store().setTurn(90);
    const { rerender, unmount } = render(controls());
    const { zoom } = store().camera;
    const { bottom } = store().insets;
    rerender(controls(240));
    expect(store().insets.bottom).toBe(240 + bottom);
    expect(store().camera.zoom).toBe(zoom);
    unmount();
    expect(store().insets).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  });

  it('stands on the strip of the year, whose room it keeps while a mode hides that', () => {
    showMap(390, 650);
    const { rerender, container } = render(controls());
    const foot = () => Number.parseFloat((container.firstElementChild as HTMLElement).style.bottom);
    const without = { bottom: store().insets.bottom, foot: foot() };
    strip = { px: 48, isHidden: false };
    rerender(controls());
    expect(store().insets.bottom).toBe(without.bottom + 48);
    expect(foot()).toBe(without.foot + 48);
    const { camera } = store();
    strip = { px: 48, isHidden: true };
    rerender(controls());
    expect(store().camera).toEqual(camera);
    expect(foot()).toBe(without.foot);
    // A sheet covers the strip, or stands on it, and then has it in its own height.
    strip = { px: 48, isHidden: false };
    rerender(controls(240));
    expect(store().insets.bottom).toBe(240 + without.bottom);
    expect(foot()).toBe(240 + without.foot);
    expect(store().camera).toEqual(camera);
  });

  it('keeps the plot above the strip on a map with columns beside it too', () => {
    strip = { px: 48, isHidden: false };
    showMap(1200, 650);
    render(controls());
    expect(store().insets.bottom).toBe(48);
  });

  it('stands in a row beside a panel on a phone on its side, and in columns without it', () => {
    const isRow = () =>
      screen.getAllByRole('button').at(-1)?.getAttribute('aria-label') === 'Zoom in';
    showMap(678, 298);
    render(controls());
    const { camera } = store();
    expect(isRow()).toBe(false);
    showMap(358, 298, 320);
    expect(isRow()).toBe(true);
    expect(store().insets).toMatchObject({ left: 0, right: 0 });
    expect(store().insets.bottom).toBeGreaterThanOrEqual(48);
    // The plot does not change its size for that.
    expect(store().camera).toEqual(camera);
    showMap(678, 298, 0);
    expect(isRow()).toBe(false);
    expect(store().camera).toEqual(camera);
    // A larger screen has the width for columns with the panel as well.
    showMap(700, 756, 384);
    expect(isRow()).toBe(false);
  });

  it('turns the map a quarter, and says where north has gone', () => {
    showMap(390, 650);
    render(controls());
    fireEvent.click(screen.getByRole('button', { name: 'Turn the map. North is up' }));
    expect(store().turn).toBe(90);
    expect(screen.getByRole('button', { name: /North is to the right/ })).toBeDefined();
  });

  it('has its buttons in the order in which they are seen', () => {
    const order = () =>
      screen
        .getAllByRole('button')
        .slice(1)
        .map((b) => b.getAttribute('aria-label'));
    showMap(390, 650);
    render(controls());
    expect(order()).toEqual(['Show the whole plot', 'Zoom out', 'Zoom in']);
    showMap(1200, 650);
    expect(order()).toEqual(['Zoom in', 'Zoom out', 'Show the whole plot']);
  });

  it('opens the choices about the view, except in a mode', () => {
    showMap(390, 650);
    const onPressView = vi.fn();
    const { rerender } = render(
      <MapControls northBearingDeg={0} unit="m" coveredPx={0} onPressView={onPressView} />,
    );
    const button = screen.getByRole('button', { name: 'View options', expanded: false });
    expect(button.textContent).toBe('View');
    fireEvent.click(button);
    expect(onPressView).toHaveBeenCalledOnce();
    rerender(controls());
    expect(screen.queryByRole('button', { name: 'View options' })).toBeNull();
  });

  it('keeps to one row with large letters, and takes two beside a panel', () => {
    const letters = (px: number, mapPx = 360, heightPx = 500) => {
      document.documentElement.style.fontSize = `${px}px`;
      showMap(mapPx, heightPx);
      const { unmount } = render(
        <MapControls northBearingDeg={0} unit="m" coveredPx={0} onPressView={vi.fn()} />,
      );
      const { bottom } = store().insets;
      const hasScale = screen.queryByRole('img', { name: /^Scale bar/ }) !== null;
      unmount();
      return { bottom, hasScale };
    };
    const usual = letters(16);
    const large = letters(20);
    const larger = letters(24);
    const besidePanel = letters(20, 260);
    const onItsSide = letters(24, 644, 264);
    document.documentElement.style.fontSize = '';
    expect(usual).toEqual({ bottom: 56, hasScale: true });
    expect(large).toEqual({ bottom: 71, hasScale: false });
    expect(larger).toEqual({ bottom: 86, hasScale: false });
    // The second row, with the gap between them.
    expect(besidePanel).toEqual({ bottom: 71 + 53, hasScale: false });
    // In columns at the left and right of the plot.
    expect(onItsSide).toEqual({ bottom: 0, hasScale: true });
  });

  it('has a scale bar as long as the row leaves room for, or none', () => {
    expect([320, 360, 390, 430].map((width) => scaleRoom(width, true))).toEqual([0, 38, 68, 84]);
    expect(scaleRoom(320, false)).toBe(54);
    expect(scaleRoom(402, true, 1.25)).toBe(52);
  });
});

const Key = () => <p>Key to the colours</p>;
const layer = (id: string, over: Partial<MapLayer> = {}): MapLayer => ({
  id,
  order: 1,
  label: id,
  useNodes: () => [],
  Legend: id === 'Rotation' ? Key : undefined,
  ...over,
});
const layers = [layer('Moisture'), layer('Rotation'), layer('Roots', { kind: 'always' })];

describe('ViewSheet', () => {
  const sheet = (over: Partial<Parameters<typeof ViewSheet>[0]> = {}) => (
    <ViewSheet open onClose={vi.fn()} layers={layers} onShowList={vi.fn()} {...over} />
  );

  it('offers one layer at a time, and says nothing of layers while there are none', () => {
    const { rerender } = render(sheet());
    const choice = screen.getByRole('group', { name: 'Show on the map' });
    expect(within(choice).getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Natural' })).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('radio', { name: 'Rotation' }));
    expect(store().layerId).toBe('Rotation');
    fireEvent.click(screen.getByRole('radio', { name: 'Natural' }));
    expect(store().layerId).toBeNull();
    rerender(sheet({ layers: layers.slice(2) }));
    expect(screen.queryByRole('group', { name: 'Show on the map' })).toBeNull();
  });

  it('chooses the grid, shows names, turns the plot either way and leads to the list', () => {
    const onShowList = vi.fn();
    render(sheet({ onShowList }));
    expect(screen.getByRole('radio', { name: '1 m' })).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('radio', { name: '10 cm' }));
    expect(store().gridCm).toBe(10);
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(store().gridCm).toBeNull();
    expect(screen.getByRole('switch', { name: 'Names', checked: false })).toBeDefined();
    fireEvent.click(screen.getByText('Names'));
    expect(store().hasNames).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Turn the plot right' }));
    expect(store().turn).toBe(90);
    fireEvent.click(screen.getByRole('button', { name: 'Turn the plot left' }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn the plot left' }));
    expect(store().turn).toBe(270);
    fireEvent.click(screen.getByRole('button', { name: 'Show as a list' }));
    expect(onShowList).toHaveBeenCalledOnce();
  });

  it('shows the whole plot above it, and gives it its size back afterwards', () => {
    showMap(390, 650);
    store().setTurn(90);
    const { zoom } = store().camera;
    const { rerender } = render(sheet());
    act(() => store().setInsets('sheet', { bottom: 300 }, null));
    expect(store().camera.zoom).toBeLessThan(zoom);
    rerender(sheet({ open: false }));
    expect(store().camera.zoom).toBe(zoom);
  });
});

describe('LayerKey', () => {
  it('says what is on the map and takes it off again, and hands the focus on', () => {
    const onHide = vi.fn();
    const { container } = render(<LayerKey layers={layers} onHide={onHide} />);
    expect(container.childElementCount).toBe(0);
    act(() => store().setLayer('Rotation'));
    expect(screen.getByText('Rotation')).toBeDefined();
    expect(screen.getByText('Key to the colours')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Hide Rotation' }));
    expect(store().layerId).toBeNull();
    expect(container.childElementCount).toBe(0);
    expect(onHide).toHaveBeenCalledOnce();
  });
});
