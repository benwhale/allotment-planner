import { describe, expect, it } from 'vitest';
import { cropNoun } from '@/domain/schedule';
import { type Draft, drafting, FOR_GOOD, type Unplaced } from '@/domain/suggest';
import type { GrowItem } from '@/domain/types';
import {
  at,
  crop,
  drafted,
  grew,
  inputFor,
  list,
  placements,
  plot,
  SEASON,
  TODAY,
} from '@/test/drafting';
import { testAmendment, testBed } from '@/test/growing';
import {
  aboutWords,
  barsOf,
  notesOf,
  placeWords,
  reasonsFor,
  reasonsOf,
  standingWords,
  summaryWords,
  wayOf,
  whyWords,
} from './words';

const names = { crops: (id: string) => cropNoun(crop(id)), year: SEASON, today: TODAY };
const oneBed = [testBed('Bed 1')];
const lots = { amount: 'lots' as const };

describe('the draft in a line', () => {
  const words = (placed: number, unplaced: number, asked = 2, room = 8) =>
    summaryWords({
      beds: [{ placements: Array(placed).fill({}) }],
      unplaced: Array(unplaced).fill({}),
      asked,
      room,
    } as unknown as Draft);

  it('counts the crops that have a place', () => {
    expect(words(18, 2)).toMatch(/^18 of your 20 crops have a place\./);
    expect(words(1, 2)).toMatch(/^1 of your 3 crops has a place\./);
    expect(words(0, 1)).toMatch(/^Your crop has no place yet\./);
    expect(words(4, 0)).toMatch(/^All your 4 crops have a place\./);
    expect(words(1, 0)).toMatch(/^Your crop has a place\./);
    expect(words(0, 0)).toBe('Nothing on your list needs a place from this draft.');
  });

  it('compares the list with the plot', () => {
    expect(words(4, 0, 6.8, 8.1)).toContain('about 7 beds, and you have about 8 beds free.');
    expect(words(4, 3, 11, 8)).toContain('about 11 beds, and you only have about 8 beds free.');
    expect(words(1, 0, 0.5, 1)).toContain('about half a bed, and you have about one bed free.');
  });
});

describe('a crop among another one', () => {
  it('is said to be, with its count and its bed', () => {
    const [radish] = placements(
      drafted(inputFor(list('leek', ['radish', { plants: 30 }]), plot({ beds: oneBed }))),
    ).filter((one) => one.crop.id === 'radish');
    if (!radish) throw new Error('It has a place');
    expect(placeWords(radish)).toMatch(
      /^Among the leeks with room for about 30 radishes, .* to .*\.$/,
    );
    expect(aboutWords(radish)).toBe('Among the leeks with room for about 30 radishes in Bed 1.');
  });
});

describe('a crop in its bed', () => {
  const input = inputFor(
    list(['potato-second-early', lots], ['leek', lots]),
    plot({ beds: oneBed, amendments: [testAmendment('Bed 1', 'manure', '2026-11-08')] }),
  );
  const [potatoes, leeks] = placements(drafted(input));
  if (!potatoes || !leeks) throw new Error('Both have a place');

  it('is a part of it, from when to when, after what', () => {
    expect(placeWords(potatoes)).toMatch(
      /^All of the bed for 12 of the 24 second early potato plants, \w+ \w+ to \w+ \w+\.$/,
    );
    expect(placeWords(leeks)).toMatch(/, after the second early potatoes\.$/);
    expect(aboutWords(leeks)).toMatch(
      /^All of Bed 1 for about \d+ leeks, after the second early potatoes\.$/,
    );
  });

  it('says that it has to make way for the next one', () => {
    expect(notesOf({ ...potatoes, outBy: '2027-07-22' }, names)).toContain(
      'It has to be out by about late Jul, for the crop after it.',
    );
  });

  it('has the strongest things that speak for it, and no more than asked for', () => {
    expect(reasonsFor(potatoes, names, 1).goodWords).toEqual(["Manured in Nov '26."]);
    expect(reasonsFor(potatoes, names).goodWords.length).toBeGreaterThan(1);
    const small = { ...potatoes, notes: [{ kind: 'text', text: 'A small thing' } as const] };
    expect(reasonsOf(small, names, 2).noteWords).toBe('A small thing.');
    const plain = reasonsOf({ ...potatoes, pros: [], cons: [] }, names);
    expect(plain.goodWords).toEqual(['The ground is free for all the time it needs.']);
  });

  it('has a bar for each thing to do, and one for the harvest', () => {
    expect(barsOf(potatoes).map(({ label, look }) => [label, look])).toEqual([
      ['Plant', 'outdoors'],
      ['Lift', 'harvest'],
    ]);
  });

  it('is warned about where its family has just been', () => {
    const kept = list(['leek', at('Bed 1', 0, 6, { kept: true })]);
    const records = plot({ beds: oneBed, plantings: [grew('onion', 'Bed 1')] });
    const [there] = placements(drafting(inputFor(kept, records)).draft);
    if (!there) throw new Error('It stays where its owner put it');
    const [warning] = reasonsFor(there, names).warnings;
    expect(warning).toMatchObject({ id: 'rotation', title: 'Its family was here lately' });
    expect(warning?.detail).toMatch(/^The onion family last grew here in 2026\./);
  });
});

it('says where pumpkins are to trail', () => {
  const [pumpkins] = placements(drafted(inputFor(list('pumpkin'), plot({ beds: oneBed }))));
  if (!pumpkins) throw new Error('There is a bed for them');
  expect(aboutWords(pumpkins)).toBe(
    'All of Bed 1 for about 3 pumpkin plants trailing over the paths.',
  );
});

it('says what is in a bed whatever the draft does', () => {
  const words = (from: string, until: string) => standingWords({ from, until }, TODAY);
  expect(words('', '2027-04-05')).toBe(
    'Growing now. The plan counts on its ground from about early Apr.',
  );
  expect(words('2024-03-01', FOR_GOOD)).toBe('Growing now, for years.');
  expect(words('2027-04-15', '2027-09-25')).toBe('In the plan already, mid Apr to late Sep.');
  expect(words('2027-03-15', FOR_GOOD)).toBe('In the plan already, from about mid Mar, for years.');
});

it('says of another bed what would have to make way there', () => {
  const items = list(
    ['carrot', { ...at('Bed 1', 0, 3), plants: 60 }],
    ['onion', { ...at('Bed 2', 0, 12), ...lots }],
  );
  const input = inputFor(items, plot());
  const around = { cropOf: crop, beds: input.records.beds };
  const [way] = drafting(input)
    .movesFor('carrot')
    .map((move) => wayOf(move, names, around));
  expect(way?.isClosed).toBe(false);
  expect(way?.roomWords).toMatch(/^A quarter of the bed from about \w+ \w+\. .*the onions/);
  const [locked] = drafting(
    inputFor(
      items.map((item) => (item.place ? { ...item, place: { ...item.place, kept: true } } : item)),
      plot(),
    ),
  )
    .movesFor('carrot')
    .map((move) => wayOf(move, names, around));
  expect(locked).toMatchObject({ isClosed: true, roomWords: 'No room for it.', suits: 'poor' });
});

describe('a crop without a place', () => {
  const [item] = list('leek') as [GrowItem];
  const why = (one: Partial<Unplaced>) =>
    whyWords({ item, why: 'room', reasons: [], fits: null, ...one } as Unplaced, names);
  const bed = testBed('Bed 2');

  it('has a reason, and what would help', () => {
    expect(why({ why: 'untried', fits: { amount: 'some', plants: 12, bed } })).toBe(
      'There is room for it in Bed 2.',
    );
    expect(why({ why: 'late' })).toBe('It is too late to start it for 2027.');
    const reasons = [{ kind: 'no-room' as const, from: '2027-05-25', until: '2027-09-25' }];
    expect(why({ reasons, fits: { amount: 'little', plants: null, bed } })).toBe(
      'No bed has room for it from about late May to late Sep. There is room for a little of it in Bed 2.',
    );
    const full = 'No bed has room for it from about late May to late Sep.';
    expect(why({ reasons })).toBe(`${full} As a must it would choose before the others.`);
    expect(why({ reasons, item: { ...item, mustHave: true } })).toBe(full);
    expect(why({})).toBe('There is no bed for it.');
  });

  it('is told what the beds have against it', () => {
    const rotation = { kind: 'rotation' as const, group: 'allium', lastYear: 2026, minGapYears: 3 };
    const rot = { kind: 'soil-disease' as const, problemId: 'onion-white-rot', untilYear: 2036 };
    expect(why({ why: 'avoid', reasons: [rotation, rot] })).toBe(
      'Every bed that it could go in has had a disease of it.',
    );
    expect(why({ why: 'avoid' })).toBe('The soil is not ready for it in any bed.');
  });
});
