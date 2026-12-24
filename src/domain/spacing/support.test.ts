import { expect, it } from 'vitest';
import { supportOf } from './support';

const tall = { cm: 200, needsSupport: true };
const beans = { height: tall, supports: ['double-row' as const, 'wigwam' as const] };

it('takes the one that was picked, also where the crop needs none', () => {
  expect(supportOf({ support: 'wigwam' }, beans)).toBe('wigwam');
  expect(supportOf({ support: 'none' }, beans)).toBe('none');
  expect(supportOf({ support: 'net' }, beans, true)).toBe('net');
  const squash = { height: { cm: 60, needsSupport: false }, supports: ['arch' as const] };
  expect(supportOf({ support: 'arch' }, squash)).toBe('arch');
  expect(supportOf({}, squash)).toBe('none');
});

it('otherwise takes the usual one of a crop that has to have one', () => {
  expect(supportOf({}, beans)).toBe('double-row');
  expect(supportOf({}, { ...beans, height: { cm: 40, needsSupport: false } })).toBe('none');
  // A crop of the user's own that says no more than that it needs one.
  expect(supportOf({}, { height: tall })).toBe('canes');
  expect(supportOf({}, { height: tall, supports: [] })).toBe('canes');
});

it('needs none for a crop that climbs its host', () => {
  expect(supportOf({}, beans, true)).toBe('none');
});
