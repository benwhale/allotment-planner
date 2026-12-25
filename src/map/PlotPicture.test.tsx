import { fireEvent, render } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import starter from '../../docs/starter-plot.json';
import { starterBeds } from '../test/growing';
import { PlotPicture } from './PlotPicture';
import type { MapLayout, PlantLook } from './types';

const layout = {
  plot: { ...starter.plot, id: 'plot' },
  areas: [],
  beds: starterBeds(),
  trees: [],
  structures: [],
} as unknown as MapLayout;
/** The first row of beds, from their left edge to their right one. */
const within = { x: 0, y: 370, w: 980, h: 120 };
const leeks: PlantLook = {
  plantingId: 'leeks',
  bedId: 'Bed 1',
  cropName: 'Leeks',
  glyph: 'leek',
  colour: '#5b8c5a',
  positions: [{ x: 60, y: 60, row: 0 }],
  plantCm: 20,
  spreadCm: 20,
  stage: 3,
  seed: 1,
};

it('shows a part of the plot with its names, what grows there and what a page adds', () => {
  const { container } = render(
    <PlotPicture
      layout={layout}
      within={within}
      widthPx={490}
      date="2027-07-10"
      plants={[leeks]}
      addNodes={(scene, { zoom }) => [
        {
          key: 'mark',
          band: 'badges',
          type: 'mark',
          at: { x: 100, y: 400 },
          content: <text>{`${scene.plants.length} at ${zoom}`}</text>,
        },
      ]}
    />,
  );
  const svg = container.querySelector('svg[width="490"]');
  expect(svg?.getAttribute('viewBox')).toBe('0 370 980 120');
  expect(svg?.getAttribute('height')).toBe('60');
  expect(svg?.getAttribute('aria-hidden')).toBe('true');
  expect(svg?.textContent).toContain('1 at 0.5');
  expect(svg?.querySelectorAll('[data-plants]')).toHaveLength(1);
  expect(svg?.querySelectorAll('.map-label').length).toBeGreaterThan(2);
});

it('tells where on the plot it was tapped, also when it is turned', () => {
  const onTap = vi.fn();
  const picture = (turn: 0 | 90) => (
    <PlotPicture
      layout={layout}
      within={within}
      widthPx={turn ? 60 : 490}
      date="2027-07-10"
      turn={turn}
      onTap={onTap}
    />
  );
  const { container, rerender } = render(picture(0));
  const tap = (clientX: number, clientY: number) =>
    fireEvent.click(container.querySelector('svg[aria-hidden]') as Element, { clientX, clientY });
  tap(100, 20);
  expect(onTap).toHaveBeenLastCalledWith({ x: 200, y: 410 });
  rerender(picture(90));
  // The foot of the plot is at the left now.
  tap(10, 100);
  expect(onTap).toHaveBeenLastCalledWith({ x: 200, y: 470 });
});
