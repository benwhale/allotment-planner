import { describe, expect, it } from 'vitest';
import { drawRulers, rulerMarks } from './Ruler';
import type { MapTurn } from './types';

const side = { zeroPx: 0, fromPx: 0, toPx: 400 };
const words = (...args: Parameters<typeof rulerMarks>) =>
  rulerMarks(...args).flatMap((mark) => mark.words ?? []);

describe('the marks of a ruler', () => {
  it('have words as close together as there is room for', () => {
    expect(words(side, 0.6, 'm')).toEqual(['1 m', '2 m', '3 m', '4 m', '5 m', '6 m']);
    expect(words(side, 1.2, 'm')).toEqual(['0.5 m', '1 m', '1.5 m', '2 m', '2.5 m', '3 m']);
    expect(words(side, 3.5, 'cm').slice(0, 3)).toEqual(['20 cm', '40 cm', '60 cm']);
    expect(words(side, 3, 'ft').slice(0, 3)).toEqual(['1 ft', '2 ft', '3 ft']);
  });

  it('leave room for a thousand centimetres', () => {
    for (let zoom = 0.5; zoom <= 4; zoom += 0.05) {
      const marks = rulerMarks({ zeroPx: -900 * zoom, fromPx: 0, toPx: 800 }, zoom, 'cm');
      const said = marks.filter((mark) => mark.words);
      expect(said.some(({ words }) => words === '1,000 cm')).toBe(true);
      const gaps = said.slice(1).map(({ px }, i) => px - (said[i]?.px ?? 0));
      // The longest, '1,000 cm', is 57 px wide in the browser.
      expect(Math.min(...gaps)).toBeGreaterThan(60);
    }
  });

  it('count from the edge of the plot, also when that is off the screen', () => {
    const marks = rulerMarks({ zeroPx: -500, fromPx: 20, toPx: 300 }, 1, 'm');
    expect(marks[0]).toEqual({ px: 20, words: null }); // 5.2 m, in the corner of both rulers
    expect(marks.find((mark) => mark.words)).toEqual({ px: 50, words: '5.5 m' });
  });
});

describe('the rulers', () => {
  const seen = {
    plot: { widthCm: 1000, heightCm: 500 },
    turn: 0 as MapTurn,
    viewport: { width: 400, height: 600 },
  };
  const plate = (camera: Parameters<typeof drawRulers>[0], over: Partial<typeof seen> = {}) =>
    /map-ruler-plate" d="([^"]+)"/.exec(drawRulers(camera, { ...seen, ...over }, 'm'))?.[1];

  it('come when the map is close', () => {
    expect(drawRulers({ x: 0, y: 0, zoom: 0.4 }, seen, 'm')).toBe('');
    expect(plate({ x: 0, y: 0, zoom: 0.5 })).toBeDefined();
  });

  it('stand outside the plot, or at the edge of the map', () => {
    // The top left of the plot is at 50, 60 on the screen.
    expect(plate({ x: -50, y: -60, zoom: 1 })).toBe('M30.0 40.0H400.0V60.0H50.0V560.0H30.0Z');
    expect(plate({ x: 100, y: 100, zoom: 1 })).toBe('M0.0 0.0H400.0V20.0H20.0V400.0H0.0Z');
    expect(plate({ x: 2000, y: 0, zoom: 1 })).toBeUndefined(); // the plot is off the screen
  });

  it('go by how the plot is seen when it is turned', () => {
    const turned = { ...seen, turn: 90 as MapTurn, viewport: { width: 900, height: 2000 } };
    expect(plate({ x: -50, y: -60, zoom: 1 }, turned)).toContain('H550.0');
  });
});
