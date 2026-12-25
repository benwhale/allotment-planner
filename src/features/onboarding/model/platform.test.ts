import { describe, expect, it } from 'vitest';
import { keepsOwnRecords, wayFor } from './platform';

const KIT = 'AppleWebKit/605.1.15 (KHTML, like Gecko)';
const iPhone = `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${KIT}`;
const mac = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ${KIT}`;
const android = 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/149.0.0.0 Mobile';
const way = (userAgent: string, { touches = 5, hasPrompt = false } = {}) =>
  wayFor({ userAgent, maxTouchPoints: touches, hasPrompt });

describe('the way to the home screen', () => {
  it('is that of the browser', () => {
    expect(way(`${iPhone} Version/26.0 Mobile/15E148 Safari/604.1`)).toBe('safari');
    expect(way(`${iPhone} CriOS/149.0 Mobile/15E148 Safari/604.1`)).toBe('ios');
    expect(way(`${iPhone} FxiOS/150.0 Mobile/15E148 Safari/605.1.15`)).toBe('ios');
    expect(way(`${iPhone} Version/18.7 EdgiOS/149.0 Mobile/15E148 Safari/605.1.15`)).toBe('ios');
    expect(way(android)).toBe('menu');
  });

  it('is not that of Safari in an app that shows pages', () => {
    expect(way(`${iPhone} GSA/390.0 Mobile/15E148 Safari/604.1`)).toBe('ios');
    expect(way(`${iPhone} Mobile/22G86 [FBAN/FBIOS;FBAV/500.0;FBBV/1]`)).toBe('ios');
    expect(way(`${iPhone} Mobile/22G86 Instagram 400.0 (iPhone17,1; iOS 18_6)`)).toBe('ios');
  });

  it('knows an iPad from a Mac by its touch screen', () => {
    expect(way(`${mac} Version/26.0 Safari/605.1.15`)).toBe('safari');
    expect(way(`${mac} CriOS/149.0 Version/11.1.1 Safari/605.1.15`)).toBe('ios');
    expect(way(`${mac} Version/26.0 Safari/605.1.15`, { touches: 0 })).toBe('dock');
    expect(way(mac.replace(KIT, 'AppleWebKit/537.36 Chrome/149.0.0.0'), { touches: 0 })).toBe(
      'menu',
    );
  });

  it('leads to an app with records of its own where Apple makes it', () => {
    expect((['safari', 'ios', 'dock'] as const).every(keepsOwnRecords)).toBe(true);
    expect((['prompt', 'menu'] as const).some(keepsOwnRecords)).toBe(false);
  });

  it('is a button where the browser offers one', () => {
    expect(way(android, { hasPrompt: true })).toBe('prompt');
  });
});
