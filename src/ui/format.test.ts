import { describe, expect, it } from 'vitest';
import { formatLength, formatSize } from './format';

describe('format', () => {
  it('writes lengths in the chosen unit', () => {
    expect(formatLength(340)).toBe('3.4 m');
    expect(formatLength(340, 'cm')).toBe('340 cm');
    expect(formatLength(340, 'ft')).toBe('11 ft 2 in');
    expect(formatLength(20, 'ft')).toBe('8 in');
    expect(formatLength(305, 'ft')).toBe('10 ft');
  });

  it('writes the size of a shape', () => {
    expect(formatSize({ type: 'rect', x: 0, y: 0, w: 120, h: 300, rotationDeg: 45 })).toBe(
      '1.2 × 3 m',
    );
    expect(formatSize({ type: 'circle', cx: 0, cy: 0, r: 90 })).toBe('1.8 m across');
  });
});
