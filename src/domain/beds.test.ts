import { expect, it } from 'vitest';
import { edgingOf } from './beds';

it('takes a raised bed to have boards and one at ground level none, unless it is said', () => {
  expect(edgingOf({ raised: true })).toBe('timber');
  expect(edgingOf({ raised: false })).toBe('none');
  expect(edgingOf({ raised: true, edging: 'none' })).toBe('none');
  expect(edgingOf({ raised: true, edging: 'brick' })).toBe('brick');
  expect(edgingOf({ raised: false, edging: 'timber' })).toBe('timber');
});
