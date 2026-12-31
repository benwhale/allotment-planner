import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { monthAhead, nextPlan, referenceFrost } from '../schedule';
import type { Crop, GrowItem, Planting } from '../types';
import { outlookFor } from '.';
import type { HowMuch } from './numbers';
import {
  amountWords,
  besideNumberWords,
  groundWords,
  placedWords,
  saidOf,
  usualWords,
  varietyNameOf,
  whenWords,
} from './words';

const frost = referenceFrost(2027);
const today = '2026-12-24';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const outlook = (id: string, over: Partial<Pick<GrowItem, 'start' | 'methodId'>> = {}) =>
  outlookFor({ crop: crop(id), variety: undefined }, { seasonYear: 2027, ...over }, frost, today);
const inApril = { start: monthAhead(4, today) };

describe('the words for a crop on the list', () => {
  const words = (...args: Parameters<typeof outlook>) =>
    whenWords(crop(args[0]), outlook(...args), today);

  it('say when it is started and when it is ready', () => {
    expect(words('leek')).toBe('Sow in a seedbed from early Mar, and lift from about late Aug.');
    expect(words('sweetcorn', inApril)).toMatch(
      /^Sow indoors in April, and pick from about (early|mid|late) (Jul|Aug|Sep)\.$/,
    );
    expect(words('phacelia', inApril)).toMatch(/^Sow outdoors in April, and cut down from about /);
    expect(words('rhubarb')).toMatch(/\. The first crop is in about .* 2\d{3}\.$/);
  });

  it('say how long it is in the ground', () => {
    expect(groundWords(crop('sweetcorn'), outlook('sweetcorn'), today)).toMatch(
      /^In the ground from about (early|mid|late) (May|Jun) to (early|mid|late) (Sep|Oct)\.$/,
    );
    expect(groundWords(crop('rhubarb'), outlook('rhubarb'), today)).toMatch(/, for years\.$/);
  });

  it('say how much of a bed it takes', () => {
    const words = (id: string, asked: HowMuch, household?: number) =>
      amountWords(crop(id), asked, household);
    expect(words('tomato', {})).toBe(
      '6 plants. Half of UK growers get about 4 to 17 kg from that much ground.',
    );
    expect(words('tomato', { plants: 1 })).toBe(
      '1 plant. Half of UK growers get about 0.7 to 2.8 kg from that much ground.',
    );
    expect(words('kale', {})).toBe(
      '4 plants. Half of UK growers get about 0.2 to 1.3 kg from that much ground.',
    );
    expect(words('calabrese', { plants: 1 })).toBe('1 plant.');
    // They weighed it outdoors only.
    expect(words('tomato-greenhouse', {})).toBe('6 plants, for about 21 kg.');
    expect(words('courgette', {}, 1)).toBe('2 plants.');
    expect(words('sweetcorn', {})).toBe('12 plants, for about 16 cobs.');
    expect(words('radish', { succession: true })).toMatch(/^40 plants at a time, every /);
    expect(words('beetroot', { succession: true, amount: 'lots' })).toBe(
      '13 plants at a time, every 24 days.',
    );
    // What nobody counts goes by the ground.
    expect(words('parsley', {})).toBe('About an eighth of a bed.');
    expect(words('rocket', { succession: true })).toMatch(/^A corner of a bed at a time, every /);
    expect(words('apple', {})).toBe('');
  });

  it('say what is usual, beside a number of their own', () => {
    const tomato = crop('tomato');
    expect(usualWords(tomato, {})).toBe('');
    expect(usualWords(tomato, { plants: 6 })).toBe('');
    expect(usualWords(tomato, { plants: 8 })).toBe('The usual for 2 people is 6.');
    expect(usualWords(tomato, { plants: 6 }, 1)).toBe('The usual for 1 person is 3.');
    // A number alone would only repeat the one above it.
    expect(besideNumberWords(crop('pumpkin'), {})).toBe('');
    expect(besideNumberWords(tomato, { plants: 8 })).toBe(
      '8 plants. Half of UK growers get about 6 to 22 kg from that much ground. The usual for 2 people is 6.',
    );
  });

  it('name the variety, also one that the library does not have', () => {
    const variety = crop('leek').varieties[0];
    expect(varietyNameOf({ varietyId: variety?.id }, variety)).toBe(variety?.name);
    expect(varietyNameOf({ varietyId: 'gone', varietyName: 'Musselburgh' }, undefined)).toBe(
      'Musselburgh',
    );
    expect(varietyNameOf({ varietyName: 'From a neighbour' }, undefined)).toBe('From a neighbour');
  });
});

describe('a caution about a crop on the list', () => {
  const beans = crop('broad-bean');
  const said = (id: string, asked: Partial<Pick<GrowItem, 'start' | 'methodId'>>) => {
    const variety = builtInCatalogue.variety('broad-bean', id);
    if (!variety) throw new Error(id);
    const item = { seasonYear: 2028, ...asked };
    return saidOf(item, { crop: beans, variety }, { frost, today }).caution;
  };
  const autumn = { methodId: 'autumn-direct-sow' } as const;

  it('is given for a way of growing that is not for its variety, without a time too', () => {
    const caution = {
      title: 'Not how Witkiem Manita is usually grown',
      detail:
        'Choose a variety that suits this, such as Aquadulce Claudia, The Sutton or De Monica.',
    };
    expect(said('witkiem-manita', autumn)).toEqual(caution);
    expect(said('witkiem-manita', { start: monthAhead(11, today) })?.title).toBe(caution.title);
  });

  it('is not given for one that works, nor for what the app chose itself', () => {
    expect(said('aquadulce-claudia', autumn)).toBeNull();
    expect(said('aquadulce-claudia', { methodId: 'direct-sow' })).toBeNull();
    expect(said('witkiem-manita', {})).toBeNull();
  });
});

it('says what is next for a plan, and that the rest is growing', () => {
  const [method] = crop('leek').methods;
  if (!method) throw new Error('leek');
  const planting = (seasonYear: number, over: Partial<Planting> = {}): Planting => ({
    id: 'row',
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
    plotId: 'plot',
    bedId: 'bed-1',
    cropId: 'leek',
    methodId: method.id,
    layout: 'rows',
    seasonYear,
    plan: nextPlan({ crop: crop('leek'), method }, frost, `${seasonYear}-01-01`),
    actual: {},
    seed: 1,
    ...over,
  });
  const ctx = { crop: crop('leek'), frost, today };
  expect(placedWords(planting(2027), ctx)).toMatch(/^Planned: sow in a seedbed \d+ .* Mar\.$/);
  expect(placedWords(planting(2027, { actual: { sowDirect: '2026-04-02' } }), ctx)).toBe(
    'Growing now.',
  );
  expect(placedWords(planting(2025), ctx)).toBe('Planned, and never started.');
});
