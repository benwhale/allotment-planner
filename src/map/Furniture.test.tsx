import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NorthPoint, ScaleBar, scaleBarCm } from './Furniture';

describe('scale bar', () => {
  it('is the longest round length that fits', () => {
    expect(scaleBarCm(0.224, 84, 'm')).toBe(200);
    expect(scaleBarCm(0.4, 84, 'm')).toBe(200);
    expect(scaleBarCm(0.45, 84, 'cm')).toBe(100);
    expect(scaleBarCm(0.05, 84, 'm')).toBe(1000);
    expect(scaleBarCm(4, 84, 'm')).toBe(20);
    expect(scaleBarCm(0.4, 84, 'ft')).toBeCloseTo(5 * 30.48);
  });

  it('fits and stays long enough to measure with at every zoom', () => {
    for (let zoom = 0.02; zoom <= 4; zoom *= 1.07) {
      const px = scaleBarCm(zoom, 84, 'm') * zoom;
      expect(px).toBeLessThanOrEqual(84);
      expect(px).toBeGreaterThan(84 / 2.6);
    }
  });

  it('says how long it is, in the unit of the user', () => {
    const { rerender } = render(<ScaleBar zoom={0.4} longestPx={84} unit="m" />);
    expect(screen.getByRole('img', { name: 'Scale bar, 2 m' })).toBeDefined();
    rerender(<ScaleBar zoom={0.4} longestPx={84} unit="cm" />);
    expect(screen.getByRole('img', { name: 'Scale bar, 200 cm' })).toBeDefined();
    rerender(<ScaleBar zoom={0.4} longestPx={84} unit="ft" />);
    expect(screen.getByRole('img', { name: 'Scale bar, 5 ft' })).toBeDefined();
    rerender(<ScaleBar zoom={4} longestPx={84} unit="ft" />);
    expect(screen.getByRole('img', { name: 'Scale bar, 6 in' })).toBeDefined();
  });
});

describe('north point', () => {
  it('says where north is and turns the map', () => {
    const onPress = vi.fn();
    const { rerender } = render(<NorthPoint bearingDeg={0} onPress={onPress} />);
    fireEvent.click(screen.getByRole('button', { name: 'Turn the map. North is up' }));
    expect(onPress).toHaveBeenCalledOnce();
    const at = (bearingDeg: number) => {
      rerender(<NorthPoint bearingDeg={bearingDeg} onPress={onPress} />);
      return screen.getByRole('button').getAttribute('aria-label')?.replace(/.*is /, '');
    };
    expect([90, 180, 270, 360, 450].map(at)).toEqual([
      'to the right',
      'down',
      'to the left',
      'up',
      'to the right',
    ]);
    expect(at(40)).toBe('up and to the right');
    expect(at(-20)).toBe('up');
  });
});
