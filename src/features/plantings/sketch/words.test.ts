import { describe, expect, it } from 'vitest';
import type { BedChoice, Suits } from '@/domain/grow-list/beds';
import { leek } from '@/domain/schedule/test-crops';
import { placeIn } from '../model/grown';
import { proposalFor } from '../model/subject';
import { aBed, growing } from '../model/test-grown';
import { bestWords, fitting, handWords, idleWords, landedLabel, landedWords } from './words';

const choice = (name: string, suits: Suits, isBest = false) =>
  ({ bed: { id: name, name }, suits, isBest }) as BedChoice;
const proposal = proposalFor(
  { crop: leek, variety: undefined },
  { amount: { plants: 80 } },
  placeIn(aBed, [], growing('2026-12-24')),
);
const inBed = (name: string) => ({ proposal, bed: { id: name, name } });

describe('the line in the title bar', () => {
  it('names the best beds as long as they fit', () => {
    expect(bestWords([choice('Bed 4', 'good', true), choice('Bed 5', 'good')])).toBe(
      'Best in Bed 4. Tap a bed.',
    );
    expect(bestWords([choice('Bed 4', 'good', true), choice('Bed 6', 'good', true)])).toBe(
      'Best in Bed 4 or Bed 6. Tap a bed.',
    );
    expect(
      bestWords([
        choice('The long bed by the shed', 'good', true),
        choice('Strawberry bed', 'good', true),
      ]),
    ).toBe('Best where the star is. Tap a bed.');
  });

  it('counts them when there are more, and says so when none is good', () => {
    const three = ['1', '2', '3'].map((n) => choice(`Bed ${n}`, 'good', true));
    expect(bestWords(three)).toBe('Good in any of 3 beds. Tap one.');
    expect(bestWords([choice('Bed 7', 'possible')])).toBe('Could work in Bed 7. Tap a bed.');
    expect(bestWords([choice('Bed 7', 'poor')])).toBe('No bed suits it well. Tap any bed.');
    expect(bestWords([])).toBe('No beds yet. Add some with Edit layout.');
  });

  it('says what to do when nothing is in hand', () => {
    expect(idleWords({ waiting: 2, beds: 9 })).toBe('Pick a crop below, or tap a bed.');
    expect(idleWords({ waiting: 0, beds: 9 })).toBe('Tap a bed to plan something for it.');
  });

  it('is never longer than the title bar has room for', () => {
    expect(fitting('x'.repeat(60), 'y'.repeat(43), 'short')).toBe('short');
    for (const name of ['Bed 5', 'Strawberry bed', 'The long bed by the old greenhouse']) {
      for (const before of [
        undefined,
        { bed: null },
        { bed: { id: name } },
        { bed: { id: 'x' } },
      ]) {
        expect(landedWords(inBed(name), before).short.length).toBeLessThanOrEqual(42);
      }
    }
  });
});

describe('what was done', () => {
  it('is said with the bed it came from in mind', () => {
    const bed = inBed('Bed 5');
    expect(landedLabel(bed, undefined)).toBe('80 leeks planned in Bed 5');
    expect(landedLabel(bed, { bed: null })).toBe('80 leeks planned in Bed 5');
    expect(landedLabel(bed, { bed: { id: 'Bed 2' } })).toBe('80 leeks moved to Bed 5');
    expect(landedLabel(bed, { bed: { id: 'Bed 5' } })).toBe('80 leeks moved within Bed 5');
    expect(landedWords(inBed('The long bed by the shed'), undefined)).toEqual({
      short: 'Leeks planned in The long bed by the shed.',
      full: '80 leeks planned in The long bed by the shed.',
    });
  });

  it('tells a screen reader every bed that would do', () => {
    const choices = [
      choice('Bed 4', 'good', true),
      choice('Bed 1', 'good'),
      choice('Bed 2', 'good'),
      choice('Bed 7', 'possible'),
      choice('Bed 9', 'poor'),
    ];
    expect(handWords('Leek', choices)).toBe(
      'Leek in hand. Best in Bed 4. Good in Bed 1 and Bed 2. Could work in Bed 7.',
    );
  });
});
