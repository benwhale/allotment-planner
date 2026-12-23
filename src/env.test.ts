import { describe, expect, it } from 'vitest';
import { isDemoHost, localKey, shouldRegisterServiceWorker } from './env';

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

describe('localKey', () => {
  it('differs between the app and its previews, but not between pages of one of them', () => {
    const app = localKey('theme', '/allotment-planner/');
    expect(localKey('theme', '/allotment-planner/index.html')).toBe(app);
    expect(localKey('theme', '/allotment-planner/pr-preview/pr-7/')).not.toBe(app);
    expect(localKey('examples', '/allotment-planner/')).not.toBe(app);
  });
});
