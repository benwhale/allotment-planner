import { expect, it } from 'vitest';
import { dayWords } from './day-words';

it.each([
  ['2026-06-15', 'today'],
  ['2026-06-14', 'yesterday'],
  ['2026-05-14', 'on Thu 14 May'],
  ['2025-11-14', 'on Fri 14 Nov 2025'],
])('calls %s "%s" on 15 June 2026', (date, words) => {
  expect(dayWords(date, '2026-06-15')).toBe(words);
});

it('knows yesterday across the new year', () => {
  expect(dayWords('2026-12-31', '2027-01-01')).toBe('yesterday');
});
