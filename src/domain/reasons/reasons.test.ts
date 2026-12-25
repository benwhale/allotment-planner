import { describe, expect, it } from 'vitest';
import type { Reason } from '../types';
import {
  describeReason,
  describeReasons,
  formatAbout,
  formatAgo,
  formatDay,
  formatMonth,
  formatRange,
  formatRelative,
  listOf,
  plural,
  type ReasonNames,
} from '.';

const names: ReasonNames = {
  crop: (id) => ({ 'broad-bean': 'Broad beans' })[id],
  crops: (id) => ({ sweetcorn: 'sweetcorn', parsnip: 'parsnips' })[id],
  planting: (id) => ({ p1: 'Leeks in Bed 8' })[id],
  tree: (id) => ({ t1: 'Apple tree' })[id],
  area: (id) => ({ h1: 'East hedge' })[id],
  structure: (id) => ({ s1: 'Water butt 1' })[id],
  problem: (id) => ({ clubroot: 'Clubroot' })[id],
  stock: (id) => ({ leek: 'Leek seed', potato: 'Seed potatoes' })[id],
};

describe('describeReason', () => {
  // One of every kind: adding a kind to `Reason` without a line here fails the type check.
  const examples: { [K in Reason['kind']]: [Extract<Reason, { kind: K }>, string][] } = {
    rain: [
      [{ kind: 'rain', mm: 3.4, days: 9 }, '3 mm of rain in the last 9 days'],
      [{ kind: 'rain', mm: 0.4, days: 2 }, '0.4 mm of rain in the last 2 days'],
      [{ kind: 'rain', mm: 0.02, days: 1 }, 'No rain in the last day'],
    ],
    et: [
      [
        { kind: 'et', mm: 24.6, days: 7 },
        'About 25 mm used by sun, wind and plants in the last 7 days',
      ],
    ],
    watered: [
      [
        { kind: 'watered', litres: 39.7, date: '2027-05-13' },
        'Watered on Thu 13 May, about 40 litres',
      ],
      [
        { kind: 'watered', litres: 0.4, date: '2027-05-13' },
        'Watered on Thu 13 May, about 0.4 litres',
      ],
      [
        { kind: 'watered', litres: 0.04, date: '2027-05-13' },
        'Watered on Thu 13 May, less than a litre',
      ],
    ],
    'forecast-rain': [
      [
        { kind: 'forecast-rain', mm: 9, date: '2027-05-13', probPct: 80 },
        'About 9 mm of rain expected on Thu 13 May (80% likely)',
      ],
    ],
    tree: [
      [{ kind: 'tree', treeId: 't1', sharePct: 19.6 }, 'Apple tree takes about 20% of the water'],
      [{ kind: 'tree', treeId: 'gone', sharePct: 5 }, 'A nearby tree takes about 5% of the water'],
    ],
    hedge: [
      [{ kind: 'hedge', areaId: 'h1', sharePct: 10 }, 'East hedge takes about 10% of the water'],
    ],
    cover: [
      [{ kind: 'cover', cover: 'cloche' }, 'Under a cloche, so no rain reaches it'],
      [{ kind: 'cover', cover: 'mesh' }, 'Covered with mesh, which lets rain through'],
    ],
    mulch: [[{ kind: 'mulch' }, 'Mulch is holding water in']],
    'soil-check': [
      [{ kind: 'soil-check', state: 'dry', date: '2027-05-13' }, 'You found it dry on Thu 13 May'],
    ],
    'critical-stage': [
      [
        { kind: 'critical-stage', cropId: 'broad-bean', stage: 'flowering' },
        'Steady water matters most now (Broad beans, flowering)',
      ],
    ],
    'model-reset': [
      [
        { kind: 'model-reset' },
        'This estimate restarted after a long gap, so check the soil to set it right',
      ],
    ],
    rotation: [
      [
        { kind: 'rotation', group: 'brassica', lastYear: 2026, minGapYears: 3 },
        'Brassicas last grew here in 2026. Leave 2 years in between',
      ],
      [
        { kind: 'rotation', group: 'legume', lastYear: 2026, minGapYears: 2 },
        'Peas and beans last grew here in 2026. Leave 1 year in between',
      ],
      [
        { kind: 'rotation', group: 'solanaceae', lastYear: 2026, minGapYears: 3 },
        'The potato family last grew here in 2026. Leave 2 years in between',
      ],
      [
        { kind: 'rotation', group: 'asteraceae', lastYear: 2026, minGapYears: 1 },
        'The lettuce family last grew here in 2026',
      ],
    ],
    'soil-disease': [
      [
        { kind: 'soil-disease', problemId: 'clubroot', untilYear: 2046 },
        'Clubroot was found here and can stay in the soil until 2046',
      ],
    ],
    amendment: [
      [{ kind: 'amendment', amendment: 'manure', date: '2026-11-08' }, "Manured in Nov '26"],
    ],
    season: [[{ kind: 'season', note: 'Good month to sow' }, 'Good month to sow']],
    'soil-temp': [
      [{ kind: 'soil-temp', c: 8.3, needC: 12 }, 'Soil is 8 °C and needs to be at least 12 °C'],
      [{ kind: 'soil-temp', c: 6.6, needC: 7 }, 'Soil is 6.6 °C and needs to be at least 7 °C'],
      [{ kind: 'soil-temp', c: 6.98, needC: 7 }, 'Soil is 6.9 °C and needs to be at least 7 °C'],
      [{ kind: 'soil-temp', c: 7.2, needC: 7.4 }, 'Soil is 7.2 °C and needs to be at least 7.4 °C'],
      [{ kind: 'soil-temp', c: 9, needC: 7 }, 'Soil is warm enough at 9 °C'],
    ],
    'frost-risk': [
      [
        { kind: 'frost-risk', date: '2027-05-13', tMinC: -1.2 },
        'Frost risk on Thu 13 May, down to −1 °C',
      ],
      [
        { kind: 'frost-risk', date: '2027-05-13', tMinC: -0.3 },
        'Frost risk on Thu 13 May, down to 0 °C',
      ],
      [
        { kind: 'frost-risk', date: '2027-05-13', tMinC: 1.8 },
        'Ground frost risk on Thu 13 May, with the air down to about 2 °C',
      ],
    ],
    observation: [
      [
        { kind: 'observation', milestone: 'first-flower', date: '2027-05-13' },
        'First flowers, seen on Thu 13 May',
      ],
    ],
    height: [
      [
        { kind: 'height', cm: 35, expectedCm: 60, date: '2027-05-13' },
        '35 cm tall on Thu 13 May, about 60 cm expected',
      ],
    ],
    'thermal-time': [
      [{ kind: 'thermal-time', pct: 61.7 }, 'Has had about 62% of the warmth it needs'],
      [{ kind: 'thermal-time', pct: 140 }, 'Has had all the warmth it needs'],
    ],
    drift: [
      [{ kind: 'drift', days: 9, plantingId: 'p1' }, 'Leeks in Bed 8: running about 9 days late'],
      [{ kind: 'drift', days: -1, plantingId: 'gone' }, 'Running about 1 day early'],
      [{ kind: 'drift', days: 0, plantingId: 'gone' }, 'Running on time'],
    ],
    'harvest-rate': [
      [
        { kind: 'harvest-rate', lastDate: '2027-05-13', trend: 'falling' },
        'Last picked on Thu 13 May, and the crop is slowing down',
      ],
    ],
    sharing: [
      [
        { kind: 'sharing', fact: 'climbs', cropId: 'sweetcorn' },
        'They climb the sweetcorn, so they need no canes',
      ],
      [
        { kind: 'sharing', fact: 'covers', cropId: 'sweetcorn' },
        'Their leaves cover the soil below the sweetcorn, which keeps it moist and the weeds down',
      ],
      [
        { kind: 'sharing', fact: 'undersown', cropId: 'parsnip' },
        'They cover the soil below the parsnips, and stay on after the harvest',
      ],
      [
        { kind: 'sharing', fact: 'in-time', cropId: 'parsnip', date: '2027-05-18' },
        'Picked by about mid May, before they are in the way of the parsnips',
      ],
      [
        { kind: 'sharing', fact: 'in-time', cropId: 'parsnip' },
        'Picked before they are in the way of the parsnips',
      ],
      [
        { kind: 'sharing', fact: 'cooler', cropId: 'sweetcorn' },
        'The sweetcorn will shade them in summer, which suits them',
      ],
      [
        { kind: 'sharing', fact: 'too-soon', cropId: 'sweetcorn', date: '2027-06-12', cm: 29.7 },
        'Wait for the sweetcorn to be 30 cm tall, about mid Jun',
      ],
      [
        { kind: 'sharing', fact: 'too-soon', cropId: 'sweetcorn', date: '2027-06-12' },
        'Give the sweetcorn a head start, until about mid Jun',
      ],
      [
        { kind: 'sharing', fact: 'crowded', cropId: 'parsnip', date: '2027-07-04' },
        'In the way of the parsnips from about early Jul',
      ],
      [
        { kind: 'sharing', fact: 'shaded', cropId: 'sweetcorn', date: '2027-07-04' },
        'In the shade of the sweetcorn from about early Jul',
      ],
      [{ kind: 'sharing', fact: 'swamps', cropId: 'gone' }, 'They tend to swamp the main crop'],
    ],
    'seed-age': [
      [
        { kind: 'seed-age', cropId: 'leek', ageYears: 3, keepsYears: [1, 2] },
        'Leek seed keeps about 1 to 2 years, and this will be 3 years old at its next sowing',
      ],
      [
        { kind: 'seed-age', cropId: 'carrot', ageYears: 1, keepsYears: [3, 3] },
        'Seed like this keeps about 3 years, and this will be a year old at its next sowing',
      ],
      [
        { kind: 'seed-age', cropId: 'leek', ageYears: 0, keepsYears: [1, 1] },
        'Leek seed rarely keeps beyond a year, and this is new',
      ],
      [
        { kind: 'seed-age', cropId: 'leek', ageYears: 1, keepsYears: [1, 1] },
        'Leek seed rarely keeps beyond a year, and this will be a year old at its next sowing',
      ],
      [
        { kind: 'seed-age', cropId: 'leek', keepsYears: [1, 2] },
        'Leek seed keeps about 1 to 2 years, and there is no year on this packet',
      ],
      [
        { kind: 'seed-age', cropId: 'leek', ageYears: 2, keepsYears: [2, 3], general: true },
        'Most seed keeps about 2 to 3 years, and this will be 2 years old at its next sowing',
      ],
    ],
    'seed-season': [
      [
        { kind: 'seed-season', cropId: 'potato', unit: 'tubers', over: true },
        'Seed potatoes do not keep until the next planting season',
      ],
      [
        {
          kind: 'seed-season',
          cropId: 'onion',
          unit: 'sets',
          plantBy: '2027-04-20',
          over: false,
        },
        'Sets keep for one planting season, so plant them by Tue 20 Apr',
      ],
      [
        { kind: 'seed-season', cropId: 'potato', unit: 'tubers', over: false },
        'Seed potatoes keep for one planting season',
      ],
      [
        { kind: 'seed-season', cropId: 'onion', unit: 'sets' },
        'Sets keep for one planting season, and there is no year on this packet',
      ],
    ],
    'seed-sow-by': [
      [{ kind: 'seed-sow-by', date: '2026-09-30', when: 'past' }, "Its sow-by date was in Sep '26"],
      [
        { kind: 'seed-sow-by', date: '2026-12-31', when: 'soon' },
        "The packet says to sow it by Dec '26, which is before it can next be sown",
      ],
      [
        { kind: 'seed-sow-by', date: '2027-09-30', when: 'ahead' },
        "The packet says to sow it by Sep '27",
      ],
    ],
    'seed-stock': [
      [{ kind: 'seed-stock', unit: 'seeds', left: 'empty' }, 'None left'],
      [{ kind: 'seed-stock', unit: 'cloves', left: 0 }, 'None left'],
      [{ kind: 'seed-stock', unit: 'seeds', left: 'some' }, 'Only some left'],
      [{ kind: 'seed-stock', unit: 'seeds', left: 'most' }, 'Most of it left'],
      [{ kind: 'seed-stock', unit: 'seeds', left: 'full' }, 'The packet is full'],
      [{ kind: 'seed-stock', unit: 'seeds', left: 40 }, 'About 40 seeds left'],
      [{ kind: 'seed-stock', unit: 'sets', left: 1 }, 'About 1 set left'],
      [{ kind: 'seed-stock', unit: 'g', left: 0.5 }, 'About 0.5 g left'],
    ],
    'seed-need': [
      [{ kind: 'seed-need', unit: 'seeds', sowings: 3, inBox: true }, '3 sowings planned from it'],
      [
        { kind: 'seed-need', unit: 'cloves', sowings: 1, inBox: true },
        '1 planting planned from it',
      ],
      [
        { kind: 'seed-need', unit: 'seeds', sowings: 1, count: 75, inBox: true },
        'Your plan needs about 75 seeds',
      ],
      [
        { kind: 'seed-need', unit: 'sets', sowings: 1, count: 40, inBox: false },
        'Your plan needs about 40 sets, and there are none in the box',
      ],
      [
        { kind: 'seed-need', unit: 'seeds', sowings: 1, inBox: false },
        'In your plan, and not in the box',
      ],
    ],
    'seed-test': [
      [{ kind: 'seed-test', date: '2027-03-11' }, 'You found it still fine on Thu 11 Mar'],
    ],
    'rotation-clear': [
      [
        { kind: 'rotation-clear', group: 'brassica', since: 2024 },
        'No brassicas on record here, back to 2024',
      ],
    ],
    'no-history': [[{ kind: 'no-history' }, 'Nobody noted what grew here before']],
    follows: [
      [{ kind: 'follows', cropId: 'sweetcorn' }, 'Does well after sweetcorn'],
      [{ kind: 'follows', cropId: 'mystery' }, 'Does well after what was here before'],
    ],
    'family-together': [
      [{ kind: 'family-together', group: 'allium' }, 'Together with the onion family'],
    ],
    spreads: [
      [
        { kind: 'spreads', problemId: 'clubroot', cropId: 'sweetcorn' },
        'Clubroot can spread between it and sweetcorn',
      ],
      [
        { kind: 'spreads', problemId: 'mystery', cropId: 'mystery' },
        'Disease can spread between it and what stands beside it',
      ],
    ],
    sun: [
      [
        { kind: 'sun', hours: 13.2, need: 'full' },
        'Full sun, about 13 hours on a clear day in June',
      ],
      // What it says goes by the hours that it shows.
      [{ kind: 'sun', hours: 5.6, need: 'full' }, 'Full sun, about 6 hours on a clear day in June'],
      [
        { kind: 'sun', hours: 5.4, need: 'full' },
        'About 5 hours of sun on a clear day in June, and it likes 6 or more',
      ],
      [
        { kind: 'sun', hours: 0.3, need: 'full' },
        'Less than an hour of sun on a clear day in June, and it likes 6 or more',
      ],
      [
        { kind: 'sun', hours: 9.1, need: 'part' },
        'About 9 hours of sun on a clear day in June, which is enough for it',
      ],
      [
        { kind: 'sun', hours: 2.5, need: 'part' },
        'About 3 hours of sun on a clear day in June, which is enough for it',
      ],
      // Shade is too much for lettuce as well.
      [
        { kind: 'sun', hours: 2.4, need: 'part' },
        'About 2 hours of sun on a clear day in June, and it likes 3 or more',
      ],
    ],
    'near-water': [
      [{ kind: 'near-water', structureId: 's1' }, 'Thirsty, and close to Water butt 1'],
      [{ kind: 'near-water', structureId: 'gone' }, 'Thirsty, and close to water'],
    ],
    'tall-crop': [
      [{ kind: 'tall-crop', effect: 'clear' }, 'Tall, and it shades no other bed here'],
      [
        { kind: 'tall-crop', effect: 'shades' },
        'Tall, and it takes some sun from the bed behind it',
      ],
      [{ kind: 'tall-crop', effect: 'windy' }, 'Tall, and this bed stands in the wind'],
    ],
    taken: [
      [
        { kind: 'taken', cropId: 'parsnip', until: '2027-04-12' },
        'Taken by the parsnips until about mid Apr 2027',
      ],
      [{ kind: 'taken', cropId: 'mystery', until: null }, 'Taken by something else'],
    ],
    'no-room': [
      [
        { kind: 'no-room', from: '2027-05-26', until: '2028-02-13' },
        'No bed has room for it from about late May 2027 to mid Feb 2028',
      ],
    ],
    text: [[{ kind: 'text', text: 'Anything else' }, 'Anything else']],
  };

  it.each(Object.values(examples).flat())('words %o', (reason, sentence) => {
    expect(describeReason(reason, names)).toBe(sentence);
  });

  it('names the year before the plan when nothing older is on record, and no other', () => {
    const clear = (since: number, names?: ReasonNames) =>
      describeReason({ kind: 'rotation-clear', group: 'brassica', since }, names);
    expect(clear(2026, { year: 2027 })).toBe('No brassicas here in 2026');
    expect(clear(2024, { year: 2027 })).toBe('No brassicas on record here, back to 2024');
    // A bed with a plan for next year, and nothing before it.
    expect(clear(2027, { year: 2027 })).toBe('No brassicas on record here, back to 2027');
    expect(clear(2026)).toBe('No brassicas on record here, back to 2026');
  });

  it.each([
    ['legume', 'No peas or beans here in 2026'],
    ['allium', 'Nothing from the onion family here in 2026'],
    ['asteraceae', 'Nothing from the lettuce family here in 2026'],
    ['poaceae', 'No sweetcorn or grasses here in 2026'],
    ['polygonaceae', 'Nothing from the rhubarb and buckwheat family here in 2026'],
    ['perennial', 'No perennials here in 2026'],
    ['flexible', 'Not grown here in 2026'],
    ['other', 'Not grown here in 2026'],
  ])('words a clean record of the group %s', (group, sentence) => {
    const reason: Reason = { kind: 'rotation-clear', group, since: 2026 };
    expect(describeReason(reason, { year: 2027 })).toBe(sentence);
  });

  it('says for a crop without a family how far back it is not on record', () => {
    const reason: Reason = { kind: 'rotation-clear', group: 'flexible', since: 2024 };
    expect(describeReason(reason, { year: 2027 })).toBe('Not on record here, back to 2024');
  });

  it('gives a month its year only when it could be taken for another one', () => {
    const today = '2026-12-25';
    const taken = (until: string): Reason => ({ kind: 'taken', cropId: 'parsnip', until });
    expect(describeReason(taken('2027-03-14'), { ...names, today })).toBe(
      'Taken by the parsnips until about mid Mar',
    );
    expect(describeReason(taken('2028-03-14'), { ...names, today })).toBe(
      'Taken by the parsnips until about mid Mar 2028',
    );
    const noRoom: Reason = { kind: 'no-room', from: '2027-05-26', until: '2027-10-13' };
    expect(describeReason(noRoom, { today })).toBe(
      'No bed has room for it from about late May to mid Oct',
    );
  });

  it('says a long enough gap is fine when it knows the year being planned', () => {
    const reason: Reason = { kind: 'rotation', group: 'brassica', lastYear: 2024, minGapYears: 3 };
    expect(describeReason(reason, { year: 2027 })).toBe('3 years since brassicas');
    expect(describeReason(reason, { year: 2026 })).toMatch(/2024. Leave 2 years in between$/);
    expect(describeReason(reason, { year: 2024 })).toBe('Brassicas already grew here in 2024');
    expect(describeReason(reason, { year: 2024, today: '2023-12-25' })).toBe(
      'Brassicas would already have grown here in 2024',
    );
  });

  it('calls the days around today by name when it knows the date', () => {
    const say = (reason: Reason) => describeReason(reason, { today: '2027-05-13' });
    expect(say({ kind: 'watered', litres: 40, date: '2027-05-13' })).toBe(
      'Watered today, about 40 litres',
    );
    expect(say({ kind: 'soil-check', state: 'dry', date: '2027-05-12' })).toBe(
      'You found it dry yesterday',
    );
    expect(say({ kind: 'forecast-rain', mm: 9, date: '2027-05-14', probPct: 80 })).toBe(
      'About 9 mm of rain expected tomorrow (80% likely)',
    );
    expect(say({ kind: 'soil-check', state: 'dry', date: '2027-05-11' })).toBe(
      'You found it dry on Tue 11 May',
    );
    expect(say({ kind: 'seed-test', date: '2027-05-13' })).toBe('You found it still fine today');
  });

  it("uses the crop's own words for a milestone", () => {
    const milestone = () => 'Curds showing';
    expect(
      describeReason(
        { kind: 'observation', milestone: 'heading', date: '2027-05-13' },
        { milestone },
      ),
    ).toBe('Curds showing, seen on Thu 13 May');
  });

  it('adds a full stop only where there is none', () => {
    const texts = ['Wait…', 'He said "now."', 'Plain'].map(
      (text) => ({ kind: 'text', text }) as const,
    );
    expect(describeReasons(texts)).toBe('Wait… He said "now." Plain.');
  });

  it('joins reasons into sentences', () => {
    expect(
      describeReasons(
        [
          { kind: 'rain', mm: 0, days: 9 },
          { kind: 'text', text: 'Check it.' },
          { kind: 'text', text: '' },
          { kind: 'tree', treeId: 't1', sharePct: 20 },
        ],
        names,
      ),
    ).toBe('No rain in the last 9 days. Check it. Apple tree takes about 20% of the water.');
    expect(describeReasons([])).toBe('');
  });

  it('sets rain against what was used up over the same days', () => {
    const say = (rainMm: number, usedMm: number, days = 9) =>
      describeReasons([
        { kind: 'rain', mm: rainMm, days: 9 },
        { kind: 'et', mm: usedMm, days },
      ]);
    expect(say(3.4, 31.2)).toBe(
      '3 mm of rain in the last 9 days, against about 31 mm used by sun, wind and plants.',
    );
    expect(say(0, 31.2)).toBe(
      'No rain in the last 9 days, and about 31 mm used by sun, wind and plants.',
    );
    expect(say(12, 0.02)).toBe('12 mm of rain in the last 9 days.');
    // Different days cannot be set against each other.
    expect(say(3.4, 31.2, 7)).toMatch(/9 days\. About 31 mm used .* 7 days\.$/);
    // Under a cover, no rain is there to set it against.
    expect(
      describeReasons([
        { kind: 'cover', cover: 'cloche' },
        { kind: 'et', mm: 31, days: 9 },
      ]),
    ).toMatch(/^Under a cloche, .* it\. About 31 mm used/);
  });

  it('counts trees and hedges together, and names the thirstiest', () => {
    const tree = (treeId: string, sharePct: number) =>
      ({ kind: 'tree', treeId, sharePct }) as const;
    const hedge = { kind: 'hedge', areaId: 'h1', sharePct: 8 } as const;
    const say = (...reasons: Reason[]) =>
      describeReasons(reasons, { ...names, tree: (id) => (id === 't1' ? 'Apple tree' : 'Plum') });
    expect(say(tree('t1', 31), hedge)).toBe(
      'Apple tree and East hedge take about 39% of the water.',
    );
    expect(say(tree('t1', 31), tree('t2', 14), tree('t3', 12))).toBe(
      'Apple tree and 2 others take about 57% of the water.',
    );
    expect(say(tree('t2', 14), tree('t3', 12))).toBe(
      'Plum and 1 other take about 26% of the water.',
    );
    expect(describeReasons([tree('t1', 20), hedge])).toBe(
      'Nearby trees and hedges take about 28% of the water.',
    );
  });
});

describe('listOf', () => {
  it('joins a list', () => {
    expect(listOf([], 'or')).toBe('');
    expect(listOf(['leeks'], 'or')).toBe('leeks');
    expect(listOf(['garlic', 'peas', 'leeks'], 'and')).toBe('garlic, peas and leeks');
    expect(listOf(['peas and beans', 'leeks'], 'or')).toBe('peas and beans, or leeks');
  });
});

describe('plural', () => {
  it('counts things', () => {
    expect([plural(1, 'day'), plural(0, 'day'), plural(3, 'day')]).toEqual([
      '1 day',
      '0 days',
      '3 days',
    ]);
    expect(plural(2, 'box', 'boxes')).toBe('2 boxes');
    expect([plural(1234567, 'litre'), plural(999, 'litre')]).toEqual([
      '1,234,567 litres',
      '999 litres',
    ]);
  });
});

describe('dates in words', () => {
  it('says how long ago a moment was', () => {
    const hour = 3_600_000;
    expect(formatAgo(0, 1000)).toBe('just now');
    expect(formatAgo(0, hour / 2)).toBe('30 minutes ago');
    expect(formatAgo(0, hour)).toBe('1 hour ago');
    expect(formatAgo(0, 72 * hour)).toBe('3 days ago');
  });

  it('names the day', () => {
    expect(formatDay('2027-05-13')).toBe('Thu 13 May');
    expect(formatDay('2023-12-31')).toBe('Sun 31 Dec');
    expect(formatDay('2024-01-01')).toBe('Mon 1 Jan');
  });

  it('names the month with a short year', () => {
    expect(formatMonth('2026-11-08')).toBe("Nov '26");
  });

  it('is vague about estimates', () => {
    expect([
      formatAbout('2027-07-10'),
      formatAbout('2027-07-11'),
      formatAbout('2027-07-21'),
    ]).toEqual(['early Jul', 'mid Jul', 'late Jul']);
  });

  it('shortens ranges', () => {
    expect(formatRange({ from: '2027-03-12', to: '2027-03-26' })).toBe('12 to 26 Mar');
    expect(formatRange({ from: '2027-03-28', to: '2027-04-04' })).toBe('28 Mar to 4 Apr');
    expect(formatRange({ from: '2027-03-12', to: '2027-03-12' })).toBe('12 Mar');
    expect(formatRange({ from: '2027-12-28', to: '2028-01-04' })).toBe('28 Dec to 4 Jan');
    expect(formatRange({ from: '2027-07-22', to: '2027-10-04' }, { about: true })).toBe(
      'late Jul to early Oct',
    );
    expect(formatRange({ from: '2027-07-22', to: '2027-07-30' }, { about: true })).toBe('late Jul');
  });

  it('counts days from today', () => {
    const today = '2027-05-13';
    expect(formatRelative(today, today)).toBe('today');
    expect(formatRelative('2027-05-14', today)).toBe('tomorrow');
    expect(formatRelative('2027-05-12', today)).toBe('yesterday');
    expect(formatRelative('2027-05-22', today)).toBe('in 9 days');
    expect(formatRelative('2027-05-10', today)).toBe('3 days ago');
  });
});
