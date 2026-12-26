import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Grid, gridPath } from './Grid';
import type { GridStep, MapTurn } from './types';

const plot = (widthCm: number, heightCm: number) => ({ widthCm, heightCm });

describe('the lines of the grid', () => {
  it('stand a metre apart, from the left and the top that are seen', () => {
    const on = (turn: MapTurn) => gridPath(plot(250, 150), turn, 100);
    expect(on(0)).toBe('M100 0L100 150M200 0L200 150M0 100L250 100');
    // The top of the screen is the west of the plot, its left the south.
    expect(on(90)).toBe('M0 50L250 50M100 150L100 0M200 150L200 0');
    expect(on(180)).toBe('M150 150L150 0M50 150L50 0M250 50L0 50');
  });

  it('are not drawn on the edges of the plot', () => {
    expect(gridPath(plot(200, 100), 0, 100)).toBe('M100 0L100 100');
    expect(gridPath(plot(90, 90), 0, 100)).toBe('');
  });

  it('leave out what a wider step has already', () => {
    expect(gridPath(plot(200, 20), 0, 50, 100)).toBe('M50 0L50 20M150 0L150 20');
  });
});

describe('the grid', () => {
  const lines = (zoom: number, isEditing = false, finestCm: GridStep = 100) => {
    const { container, unmount } = render(
      <svg>
        <title>Grid</title>
        <Grid
          plot={plot(1200, 800)}
          turn={0}
          zoom={zoom}
          finestCm={finestCm}
          isEditing={isEditing}
          clip="edge"
        />
      </svg>,
    );
    const found = [...container.querySelectorAll('.map-grid > g')].map((group) => {
      const [, first] =
        /M(\d+) 0L/.exec(group.querySelector('path')?.getAttribute('d') ?? '') ?? [];
      return `${first} ${group.getAttribute('class')?.replace('map-grid-', '')}`;
    });
    unmount();
    return found;
  };

  it('has a stronger line every five metres, and those alone from far off', () => {
    expect(lines(0.4)).toEqual(['100 metre', '500 strong']);
    expect(lines(0.1)).toEqual(['500 strong']);
  });

  it('gets finer for whoever comes closer to measure', () => {
    expect(lines(0.4, true)).toEqual(['100 metre', '500 strong']);
    expect(lines(0.6, true)).toEqual(['50 fine', '100 metre', '500 strong']);
    expect(lines(1.5, true)).toEqual(['50 fine', '10 fine', '100 metre', '500 strong']);
    // While the plot is only looked at, a metre is close enough.
    expect(lines(1.5)).toEqual(['100 metre', '500 strong']);
  });

  it('is as fine as somebody asks for, once there is room for the lines', () => {
    expect(lines(0.2, false, 50)).toEqual(['50 fine', '100 metre', '500 strong']);
    expect(lines(1.5, false, 50)).toEqual(['50 fine', '100 metre', '500 strong']);
    expect(lines(0.4, false, 10)).toEqual(['50 fine', '100 metre', '500 strong']);
    expect(lines(0.8, false, 10)).toEqual(['50 fine', '10 fine', '100 metre', '500 strong']);
    expect(lines(0.1, false, 10)).toEqual(['500 strong']);
  });
});
