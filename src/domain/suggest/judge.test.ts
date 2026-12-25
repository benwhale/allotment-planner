import { expect, it } from 'vitest';
import type { Reason } from '../types';
import type { Con, Term } from './fits';
import { judged } from './judge';

const text = (words: string): Reason => ({ kind: 'text', text: words });
const con = (title: string, level: Con['level'], ...words: string[]): Con => ({
  level,
  title,
  reasons: words.map(text),
});

it('says the most important first, and nothing about what only counts', () => {
  const terms: Term[] = [
    { points: -900 },
    { points: 5, pro: text('Sunny') },
    { points: 20, pro: text('Fed') },
    { points: -3, note: text('No record') },
    { points: -10, con: con('Windy', 'caution', 'In the wind') },
    { points: -5, con: con('Limed recently', 'avoid', 'Limed in Mar') },
    { points: -40, con: con('Thirsty roots', 'caution', 'A tree') },
  ];
  const { pros, cons, notes } = judged(terms);
  expect(pros).toEqual([text('Fed'), text('Sunny')]);
  expect(cons.map(({ title }) => title)).toEqual(['Limed recently', 'Thirsty roots', 'Windy']);
  expect(notes).toEqual([text('No record')]);
});

it('says what has the same title in one, as serious as the worst of it', () => {
  const { cons } = judged([
    { points: -60, con: con('Too soon', 'caution', 'Last year') },
    { points: -10, con: con('Too soon', 'avoid', 'This year') },
  ]);
  expect(cons).toEqual([con('Too soon', 'avoid', 'This year', 'Last year')]);
});
