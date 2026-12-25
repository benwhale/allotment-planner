import { expect, it } from 'vitest';
import { supportOf } from './support';

const tall = { cm: 200, needsSupport: true };
const beans = { height: tall, supports: ['double-row' as const, 'wigwam' as const] };

it('takes the one that was picked, also where the crop needs none', () => {
  expect(supportOf({ support: 'wigwam' }, beans, false)).toBe('wigwam');
  expect(supportOf({ support: 'none' }, beans, false)).toBe('none');
  expect(supportOf({ support: 'net' }, beans, true)).toBe('net');
  const squash = { height: { cm: 60, needsSupport: false }, supports: ['arch' as const] };
  expect(supportOf({ support: 'arch' }, squash, false)).toBe('arch');
  expect(supportOf({}, squash, false)).toBe('none');
});

it('otherwise takes the usual one of a crop that has to have one', () => {
  expect(supportOf({}, beans, false)).toBe('double-row');
  expect(supportOf({}, { ...beans, height: { cm: 40, needsSupport: false } }, false)).toBe('none');
  // A crop of the user's own that says no more than that it needs one.
  expect(supportOf({}, { height: tall }, false)).toBe('canes');
  expect(supportOf({}, { height: tall, supports: [] }, false)).toBe('canes');
});

it('needs none for a crop that climbs its host', () => {
  expect(supportOf({}, beans, true)).toBe('none');
});
