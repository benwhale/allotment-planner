import { describe, expect, it } from 'vitest';
import { isDemoHost, shouldRegisterServiceWorker } from './env';

describe('isDemoHost', () => {
  it('spots the shared githack origins only', () => {
    expect(isDemoHost('raw.githack.com')).toBe(true);
    expect(isDemoHost('rawcdn.githack.com')).toBe(true);
    expect(isDemoHost('example.github.io')).toBe(false);
    expect(isDemoHost('notgithack.com')).toBe(false);
  });
});

describe('shouldRegisterServiceWorker', () => {
  it('registers only for a production build on its own origin', () => {
    expect(shouldRegisterServiceWorker('example.github.io', false)).toBe(true);
    expect(shouldRegisterServiceWorker('example.github.io', true)).toBe(false);
    expect(shouldRegisterServiceWorker('raw.githack.com', false)).toBe(false);
  });
});
