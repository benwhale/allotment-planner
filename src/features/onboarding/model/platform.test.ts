import { describe, expect, it } from 'vitest';
import { wayFor } from './platform';

const iPhone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15';
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const android = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/149.0.0.0 Mobile';
const way = (userAgent: string, { touches = 5, hasPrompt = false } = {}) =>
  wayFor({ userAgent, maxTouchPoints: touches, hasPrompt });

describe('the way to the home screen', () => {
  it('is that of the browser', () => {
    expect(way(`${iPhone} Version/26.0 Mobile/15E148 Safari/604.1`)).toBe('safari');
    expect(way(`${iPhone} CriOS/149.0 Mobile/15E148 Safari/604.1`)).toBe('ios');
    expect(way(`${iPhone} FxiOS/150.0 Mobile/15E148 Safari/605.1.15`)).toBe('ios');
    expect(way(android)).toBe('menu');
  });

  it('knows an iPad from a Mac by its touch screen', () => {
    expect(way(`${mac} Version/26.0 Safari/605.1.15`)).toBe('safari');
    expect(way(`${mac} Version/26.0 Safari/605.1.15`, { touches: 0 })).toBe('menu');
  });

  it('is a button where the browser offers one', () => {
    expect(way(android, { hasPrompt: true })).toBe('prompt');
  });
});
