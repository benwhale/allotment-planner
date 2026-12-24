import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MapLayer } from '@/app/extensions';
import { useMapStore } from '@/map';
import { LayerStrip } from './LayerStrip';
import { MapControls } from './MapControls';

const store = () => useMapStore.getState();
const Key = () => <p>Key to the colours</p>;

beforeEach(() => {
  localStorage.clear();
  useMapStore.setState(useMapStore.getInitialState(), true);
  store().setPlot({ widthCm: 1500, heightCm: 800, extent: { x: 0, y: 0, w: 1500, h: 800 } });
});

describe('MapControls', () => {
  const controls = (coveredPx = 0) => (
    <MapControls northBearingDeg={0} unit="m" coveredPx={coveredPx} />
  );

  it('keeps the plot clear of the controls: above them on a phone, between them on a wide map', () => {
    store().setViewport(390, 650);
    render(controls());
    expect(store().insets).toMatchObject({ left: 0, right: 0 });
    expect(store().insets.bottom).toBeGreaterThanOrEqual(48);
    act(() => store().setViewport(1200, 650));
    expect(store().insets.bottom).toBe(0);
    expect(store().insets.left).toBeGreaterThan(48);
    expect(store().insets.right).toBeGreaterThanOrEqual(48);
  });

  it('rides on the sheet without making the plot smaller, and leaves no trace', () => {
    store().setViewport(390, 650);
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

  it('turns the map a quarter, and says where north has gone', () => {
    store().setViewport(390, 650);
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
    store().setViewport(390, 650);
    render(controls());
    expect(order()).toEqual(['Show the whole plot', 'Zoom out', 'Zoom in']);
    act(() => store().setViewport(1200, 650));
    expect(order()).toEqual(['Zoom in', 'Zoom out', 'Show the whole plot']);
  });
});

describe('LayerStrip', () => {
  const layer = (id: string, over: Partial<MapLayer> = {}): MapLayer => ({
    id,
    order: 1,
    label: id,
    useNodes: () => [],
    Legend: id === 'Rotation' ? Key : undefined,
    ...over,
  });

  it('offers one layer at a time, with its key while it is on', () => {
    render(<LayerStrip layers={[layer('Moisture'), layer('Rotation')]} />);
    expect(screen.getByRole('radio', { name: 'Natural' })).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('radio', { name: 'Rotation' }));
    expect(store().layerId).toBe('Rotation');
    expect(screen.getByText('Key to the colours')).toBeDefined();
    fireEvent.click(screen.getByRole('radio', { name: 'Natural' }));
    expect(store().layerId).toBeNull();
    expect(screen.queryByText(/^Key to/)).toBeNull();
  });

  it('is not there while there is nothing to choose', () => {
    const { container } = render(<LayerStrip layers={[layer('Roots', { kind: 'always' })]} />);
    expect(container.childElementCount).toBe(0);
  });
});
