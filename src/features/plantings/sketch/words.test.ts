import { describe, expect, it } from 'vitest';
import type { BedChoice, Suits, Warning } from '@/domain/grow-list/beds';
import { leek } from '@/domain/schedule/test-crops';
import { fitOf } from '@/domain/sharing';
import { type Grown, placeIn } from '../model/grown';
import type { Follower } from '../model/guests';
import { proposalFor } from '../model/subject';
import { aBed, aGrown, day, growing, onMixGround, threeSisters } from '../model/test-grown';
import {
  bestWords,
  carriedWords,
  fitting,
  handWords,
  idleWords,
  landedLabel,
  landedWords,
  leftWords,
  type Told,
} from './words';

const today = '2026-12-24';
const choice = (name: string, suits: Suits, isBest = false) =>
  ({ bed: { id: name, name }, suits, isBest }) as BedChoice;
const proposal = proposalFor(
  { crop: leek, variety: undefined },
  { amount: { plants: 80 } },
  placeIn(aBed, [], growing(today)),
);
const inBed = (name: string, over: Partial<Told> = {}): Told => ({
  proposal,
  bed: { id: name, name },
  newSeason: undefined,
  fewer: undefined,
  ...over,
});
const full: Partial<Told> = { proposal: { ...proposal, space: 'none' } };
const waits: Partial<Told> = {
  proposal: { ...proposal, follows: { by: '2027-07-14', isHurried: false, neighbours: [] } },
};
const cramped: Partial<Told> = { proposal: { ...proposal, space: 'little' } };
const fewer: Partial<Told> = { fewer: { fit: 20, of: 40 } };
const [corn, beans, squash] = threeSisters(today);
/** One that is there with a main crop from then on, as it was before unless told otherwise. */
const follower = (grown: Grown, over: Partial<Follower> = {}) => ({
  grown,
  before: grown,
  fit: fitOf(grown, aBed, [corn, beans, squash]),
  cutFrom: undefined,
  isTakenIn: true,
  ...over,
});
/** Sweetcorn that takes in what it finds there. */
const takingIn = (...around: Grown[]): Partial<Told> => ({
  proposal: { ...proposal, crop: corn.crop, wish: { ...proposal.wish, around } },
  followers: around.map((one) => follower(one)),
});
/** The squash has to wait for it. */
const later = onMixGround(today, 'winter-squash', {
  ...squash.row,
  plan: { ...squash.row.plan, sowIndoors: day('2027-06-10'), plantOut: day('2027-07-08') },
});
const putOff: Partial<Told> = {
  ...takingIn(squash),
  followers: [follower(later, { before: squash })],
};
const lettuces = onMixGround(today, 'lettuce-loose-leaf', { plantCount: 8 });
/** There are no longer places for all the beans. */
const tooMany: Partial<Told> = {
  followers: [follower(beans, { isTakenIn: false, fit: { ...follower(beans).fit, capacity: 2 } })],
};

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

  it('says that it is too late for the season before anything else', () => {
    const late = { missed: 2027, season: 2028 };
    const words = bestWords([choice('Bed 4', 'good', true)], late);
    expect(words).toBe('Too late for 2027, so for 2028. Tap a bed.');
    expect(fitting(words, '')).toBe(words);
    expect(handWords('Kale', [choice('Bed 4', 'good', true)], late)).toBe(
      'Kale in hand. Too late for 2027, so for 2028. Best in Bed 4.',
    );
  });

  it('says what to do when nothing is in hand', () => {
    expect(idleWords({ waiting: 2, beds: 9 })).toBe('Pick a crop below, or tap a bed.');
    expect(idleWords({ waiting: 2, beds: 9 }, true)).toBe('Pick a crop at the side, or tap a bed.');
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
        const cases = [
          ...[{}, full, waits, cramped, fewer, tooMany, putOff],
          ...[takingIn(squash), takingIn(beans, squash)],
        ];
        for (const over of [...cases, ...cases.map((one) => ({ ...one, newSeason: 2028 }))]) {
          const { short } = landedWords(inBed(name, over), before);
          expect(short.length).toBeLessThanOrEqual(42);
          if ('newSeason' in over) expect(short).toContain('for 2028');
        }
      }
    }
  });
});

describe('the line over a bed, before it is let go there', () => {
  const warning = (title: string, level: Warning['level'] = 'caution'): Warning => ({
    id: 'one',
    level,
    title,
    detail: '',
  });
  const over = (told: Partial<Told>, warnings: Warning[] = [], name = 'Bed 4') =>
    carriedWords(inBed(name, told), { warnings }, 'possible');

  it('says how good the bed is, and what is wrong with it', () => {
    expect(over({})).toBe('Bed 4: could work.');
    expect(over({}, [warning('Trees stand in it')])).toBe('Bed 4: could work. Trees stand in it.');
    expect(over({}, [warning('Kept for crops that stay')], 'The bed by the shed')).toBe(
      'Could work. Kept for crops that stay.',
    );
  });

  it('says what nobody would expect of the ground there', () => {
    expect(over(full)).toBe('Bed 4: could work. No room for it.');
    expect(over(waits)).toBe('Bed 4: could work. Free from mid Jul.');
    expect(over(fewer)).toBe('Bed 4: could work. Room for 20 of 40.');
    expect(over(cramped)).toBe('Bed 4: could work. Little room for it.');
  });

  it('says with whom it shares its ground, unless that leaves less room than it had', () => {
    const wish = { ...proposal.wish, among: [corn] as const };
    const among: Partial<Told> = { proposal: { ...proposal, wish } };
    expect(over(among)).toBe('Bed 4: could work. Among the sweetcorn.');
    expect(over(takingIn(squash))).toBe('Could work. With the winter squashes.');
    // The names of several do not fit there.
    expect(over(takingIn(beans, squash))).toBe('Could work. With what is there already.');
    expect(over(putOff)).toBe('With the winter squashes, now from 10 Jun.');
    expect(over({ ...among, ...fewer })).toBe('Bed 4: could work. Room for 20 of 40.');
    expect(landedLabel(inBed('Bed 4', among), undefined)).toBe(
      '80 leeks planned in Bed 4, among the sweetcorn',
    );
    // What was in the bed already is not among what was planned.
    expect(landedLabel(inBed('Bed 4', takingIn(beans, squash)), undefined)).toBe(
      '80 sweetcorn plants planned in Bed 4, with the climbing French beans and winter squashes',
    );
  });

  it('says it when there are not places for all of those that go along', () => {
    expect(over(tooMany)).toBe('No room for all the climbing French beans.');
    expect(over({ ...tooMany, newSeason: 2028 })).toBe('For 2028. No room for all the others.');
    expect(over({ ...tooMany, ...full })).toBe('Bed 4: could work. No room for it.');
  });

  it('says that before a caution, and after what speaks against the bed', () => {
    expect(over(waits, [warning('Trees stand in it')])).toMatch(/Free from mid Jul\.$/);
    const kept = warning('Kept for its trees', 'avoid');
    expect(over(waits, [kept])).toBe('Bed 4: could work. Kept for its trees.');
    expect(over(full, [kept])).toBe('Bed 4: could work. No room for it.');
    const soon: Warning = {
      id: 'rotation',
      level: 'avoid',
      title: 'Disease in the soil',
      detail: '',
    };
    expect(over(waits, [soon])).toBe('Bed 4: could work. Disease in the soil.');
  });

  it('names another season than the one that is sketched, whatever else there is to say', () => {
    expect(over({ newSeason: 2028 })).toBe('Bed 4: could work, for 2028.');
    expect(over({ ...full, newSeason: 2028 })).toBe('Could work, for 2028. No room for it.');
    expect(over({ newSeason: 2028 }, [], 'The long bed by the greenhouse')).toBe(
      'Could work, for 2028.',
    );
  });

  it('gives the reason before the sign, which is on the bed too', () => {
    const soon: Warning = {
      id: 'rotation',
      level: 'caution',
      title: 'Its family was here lately',
      detail: '',
    };
    const landing = inBed('Bed 1', { newSeason: 2028 });
    expect(carriedWords(landing, { warnings: [soon] }, 'possible')).toBe(
      'For 2028. Its family was here lately.',
    );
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

  it('names what goes along, for the history and as far as there is room in the title bar', () => {
    const followers = [beans, squash].map((one) => follower(one, { isTakenIn: false }));
    const mix = inBed('Bed 5', { followers });
    const names = 'Leeks, climbing French beans and winter squashes';
    expect(landedLabel(mix, { bed: { id: 'Bed 2' } })).toBe(`${names} moved to Bed 5`);
    expect(landedWords(mix, { bed: { id: 'Bed 2' } })).toEqual({
      short: 'Leeks moved to Bed 5.',
      full: `${names} moved to Bed 5.`,
    });
    const noted = { ...squash, row: { ...squash.row, notes: 'From the neighbours.' } };
    const along = [{ plantings: [beans] }, { plantings: [noted] }];
    const way = { isOpen: true, hasBegun: false, along };
    expect(leftWords(corn.crop, [corn], { name: 'Bed 5' }, way)).toEqual({
      label: 'Sweetcorn, climbing French beans and winter squashes taken out of Bed 5',
      short: 'Taken out of Bed 5, without its note.',
      full: 'Sweetcorn, climbing French beans and winter squashes taken out of Bed 5, without its note.',
    });
  });

  it('is said with whom it shares its ground now, and with what has to wait for it', () => {
    const planned = (over: Partial<Told>, name = 'Bed 5') =>
      landedWords(inBed(name, over), undefined);
    expect(planned(takingIn(squash))).toEqual({
      short: 'In Bed 5, with the winter squashes.',
      full: '80 sweetcorn plants planned in Bed 5. With the winter squashes.',
    });
    expect(planned({ ...takingIn(squash), newSeason: 2028 }).short).toBe(
      'With the winter squashes, for 2028.',
    );
    expect(planned(takingIn(squash), 'The long bed by the shed').short).toBe(
      'With the winter squashes.',
    );
    expect(planned(takingIn(beans, squash))).toEqual({
      short: 'In Bed 5, with what is there already.',
      full: '80 sweetcorn plants planned in Bed 5. With the climbing French beans and winter squashes.',
    });
    expect(planned(putOff)).toEqual({
      short: 'With the winter squashes, now from 10 Jun.',
      full: '80 sweetcorn plants planned in Bed 5. With the winter squashes, now from 10 Jun.',
    });
    expect(planned(tooMany)).toEqual({
      short: 'No room for all the climbing French beans.',
      full: 'Leeks and climbing French beans planned in Bed 5. Room for 2 of 18 climbing French bean plants.',
    });
    // It had all the places that there were, and has all of them here too.
    const cut = { followers: [follower(lettuces, { isTakenIn: false, cutFrom: 13 })] };
    expect(planned(cut)).toEqual({
      short: 'No room for all the loose-leaf lettuce.',
      full: 'Leeks and loose-leaf lettuce planned in Bed 5. Room for 8 of 13 loose-leaf lettuce plants.',
    });
  });

  it('is said with what nobody would expect of it', () => {
    const said = (over: Partial<Told>, before = { bed: { id: 'Bed 2' } }) =>
      landedWords(inBed('Bed 5', over), before);
    expect(said({ newSeason: 2028 }).short).toBe('80 leeks moved to Bed 5 for 2028.');
    expect(landedLabel(inBed('Bed 5', { newSeason: 2028 }), undefined)).toBe(
      '80 leeks planned in Bed 5 for 2028',
    );
    expect(said(fewer)).toEqual({
      short: 'Leeks moved to Bed 5. Room for 20 of 40.',
      full: '80 leeks moved to Bed 5. Room for 20 of 40.',
    });
    expect(said(waits).short).toBe('Leeks moved to Bed 5. Free from mid Jul.');
    expect(said(full).short).toBe('80 leeks moved to Bed 5. No room for it.');
  });

  it('is said of a plan that leaves its bed with what is lost and what stays', () => {
    const sowing = (notes?: string) => aGrown(today, leek, { ...(notes && { notes }) });
    const bed = { name: 'Bed 5' };
    const [open, shared, begun] = [
      { isOpen: true, hasBegun: false },
      { isOpen: false, hasBegun: false },
      { isOpen: false, hasBegun: true },
    ];
    expect(leftWords(leek, [sowing()], bed, open)).toEqual({
      label: 'Leeks taken out of Bed 5',
      short: 'Leeks taken out of Bed 5.',
      full: 'Leeks taken out of Bed 5.',
    });
    expect(leftWords(leek, [sowing()], bed, shared).label).toBe('Leeks dropped from Bed 5');
    expect(leftWords(leek, [sowing(), sowing()], bed, begun).label).toBe(
      '2 sowings dropped from Bed 5',
    );
    expect(leftWords(leek, [sowing('By the path.')], bed, open)).toMatchObject({
      label: 'Leeks taken out of Bed 5',
      short: 'Taken out of Bed 5, without its note.',
      full: 'Leeks taken out of Bed 5, without its note.',
    });
    const long = { name: 'The long bed by the old greenhouse' };
    expect(leftWords(leek, [sowing('a'), sowing('b')], long, begun).short).toBe(
      'Dropped, without its notes.',
    );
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
