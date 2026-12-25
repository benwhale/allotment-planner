import { describe, expect, it } from 'vitest';
import type { ISODate } from '../types';
import {
  type ButtAdvice,
  type ButtDay,
  type ButtLevel,
  buttDayLevel,
  buttDayWords,
  fullnessWords,
  inWords,
  lastsWords,
  levelWords,
  refillWords,
  sinceWords,
  tipWords,
  totalWords,
} from '.';

const TODAY = '2026-06-15'; // a Monday
const day = (date: ISODate, over: Partial<ButtDay> = {}): ButtDay => ({
  date,
  when: date < TODAY ? 'past' : date === TODAY ? 'today' : 'forecast',
  levelL: 100,
  caughtL: 0,
  drawnL: 0,
  ...over,
});
const level = (over: Partial<ButtLevel> = {}): ButtLevel => ({
  structureId: 'butt',
  name: 'Water butt',
  levelL: 100,
  capacityL: 200,
  roofM2: 4,
  since: { caughtL: 0, drawnL: 0, missesRain: false },
  useLPerDay: 0,
  daysUntilEmpty: null,
  nextRain: null,
  series: [],
  ...over,
});

describe('how full a butt is', () => {
  it('goes by what a look over the rim would say', () => {
    const say = (levelL: number, capacityL = 200) => fullnessWords({ levelL, capacityL });
    expect([0, 9, 10, 29].map((l) => say(l))).toEqual([
      'Empty',
      'Empty',
      'Nearly empty',
      'Nearly empty',
    ]);
    expect([50, 100, 150].map((l) => say(l))).toEqual([
      'A quarter full',
      'Half full',
      'Three quarters full',
    ]);
    expect([180, 195, 200].map((l) => say(l))).toEqual(['Nearly full', 'Full', 'Full']);
    // A can in a small one is worth more than in a tank.
    expect([say(10, 100), say(100, 1000)]).toEqual(['Nearly empty', 'Nearly empty']);
  });

  it('says how much that is, only as exactly as it is known', () => {
    const say = (levelL: number, capacityL = 200) => levelWords({ levelL, capacityL });
    expect(say(137.4)).toBe('about 140 of 200 litres');
    expect(say(43)).toBe('about 45 of 200 litres');
    expect(say(198)).toBe('about 200 litres');
    expect(say(3)).toBe('holds 200 litres');
    expect(say(640, 1000)).toBe('about 640 of 1,000 litres');
    expect(say(1080, 1200)).toBe('about 1,100 of 1,200 litres');
  });

  it('says what there is in all of them', () => {
    expect(totalWords({ levelL: 1080, capacityL: 1200 })).toBe('About 1,100 of 1,200 litres');
    expect(totalWords({ levelL: 3, capacityL: 200 })).toBe('Empty, holds 200 litres');
  });
});

describe('why it is so', () => {
  const say = (since: Partial<ButtLevel['since']>, roofM2 = 4, levelAt = '2026-06-10') =>
    sinceWords(
      level({ since: { ...level().since, ...since }, roofM2 }),
      { levelAt, levelHour: 9 },
      TODAY,
    );

  it('says what came in and went out since it was last seen', () => {
    expect(say({ caughtL: 45, drawnL: 60 })).toBe(
      'Since Wed 10 Jun about 45 litres of rain have run in, and you have taken out about 60 litres.',
    );
    expect(say({ caughtL: 28 })).toBe('Since Wed 10 Jun about 30 litres of rain have run in.');
    expect(say({ drawnL: 20 }, 0)).toBe('Since Wed 10 Jun you have taken out about 20 litres.');
  });

  it('says so when nothing has happened', () => {
    expect(say({ caughtL: 2 })).toBe(
      'Since Wed 10 Jun hardly any rain has run in, and nothing was taken out.',
    );
    expect(say({}, 0)).toBe('Since Wed 10 Jun nothing was taken out.');
  });

  it('does not call it dry when it does not know the weather', () => {
    expect(say({ missesRain: true })).toBe('Since Wed 10 Jun nothing was taken out.');
  });

  it('has nothing but rain to add on the day itself, from the hour of the level', () => {
    expect(say({ drawnL: 20 }, 4, TODAY)).toBeNull();
    expect(say({ drawnL: 20, caughtL: 41 }, 4, TODAY)).toBe(
      'Since 9:00 about 40 litres of rain have run in.',
    );
  });
});

it('says what happened to it on a day', () => {
  expect(buttDayWords(day('2026-06-10', { caughtL: 28, drawnL: 40 }))).toBe(
    'About 30 litres ran in. You took out about 40 litres.',
  );
  expect(buttDayWords(day(TODAY, { caughtL: 2, laterL: 12 }))).toBe(
    'About 12 litres should run in later.',
  );
  expect(buttDayWords(day('2026-06-20', { caughtL: 28, drawnL: 15 }))).toBe(
    'About 30 litres should run in. You may take out about 15 litres.',
  );
  expect(buttDayWords(day('2026-06-10', { caughtL: 2 }))).toBe('No change.');
  expect([0, 9.9, 10, 97].map((levelL) => buttDayLevel({ levelL }))).toEqual([
    'Empty',
    'Empty',
    '10 litres',
    '95 litres',
  ]);
});

describe('what is next', () => {
  const rain = { date: '2026-06-18', mm: 9.2, probPct: 80, addsL: 28, spillsL: 0 };
  const say = (over: Partial<typeof rain>) =>
    refillWords(level({ nextRain: { ...rain, ...over } }), TODAY);

  it('says what the next rain will bring', () => {
    expect(say({})).toBe('The 9 mm of rain expected on Thu 18 Jun should bring about 30 litres.');
    expect(say({ date: '2026-06-16', addsL: 11 })).toBe(
      'The 9 mm of rain expected tomorrow should bring about 11 litres.',
    );
    expect(say({ addsL: 3 })).toBeNull();
    expect(refillWords(level(), TODAY)).toBeNull();
  });

  it('says how much of it will run over', () => {
    expect(say({ mm: 20, addsL: 40, spillsL: 35 })).toBe(
      'The 20 mm of rain expected on Thu 18 Jun should fill it, and about 35 litres will run over.',
    );
    expect(say({ date: TODAY, addsL: 0, spillsL: 28 })).toBe(
      'It has no room for the 9 mm of rain expected later today: about 30 litres will run over.',
    );
  });

  it('says how long it lasts, while it is used', () => {
    expect(lastsWords(level({ daysUntilEmpty: 6, useLPerDay: 15 }))).toBe(
      'At the rate you use it, it is empty in about 6 days.',
    );
    expect(lastsWords(level({ daysUntilEmpty: null, useLPerDay: 15 }))).toBeNull();
    expect(lastsWords(level({ daysUntilEmpty: 0, useLPerDay: 15 }))).toBeNull();
  });
});

describe('a tip', () => {
  const tip = (over: Partial<ButtAdvice> = {}): ButtAdvice => ({
    key: 'butt:add:shed',
    kind: 'add',
    roofId: 'shed',
    capacityL: 200,
    soaks: 2.2,
    roofM2: 4.3,
    yearL: 2423,
    stormL: 32.7,
    spot: { at: { x: 0, y: 0 }, radiusCm: 34, walkM: 2.7, nearestBedId: 'b', isShaded: true },
    ...over,
  });
  const roof = { name: 'Shed', kind: 'shed' } as const;

  it('has its figures and its reasons with it', () => {
    expect(tipWords(tip(), { roof, bed: 'Bed 3' })).toEqual({
      title: 'Put a 200 litre butt by the shed',
      inShort:
        'Its roof sheds about 2,400 litres in an ordinary year. This place is about 2.5 m from the beds on average.',
      why: 'One filling is about 2 good soaks of a bed. This place is about 2.5 m from the beds on average, nearest to Bed 3. It is in the shade there, which keeps the water cool.',
    });
  });

  it('says what a place costs', () => {
    const narrows = { pastId: 'x', fromCm: 80, toCm: 41 };
    const spot = { at: { x: 0, y: 0 }, radiusCm: 34, walkM: 0.2, nearestBedId: 'b', narrows };
    const inTheWay = { ...spot, isShaded: false };
    const names = { roof, past: 'Bed 4' };
    const { why } = tipWords(tip({ kind: 'add-capacity', spot: inTheWay }), names);
    expect(why).toContain('What stands there now holds too little of it.');
    expect(why).toContain('This place is about 0.5 m from the beds on average.');
    const tooNarrow = 'It leaves 41 cm to get past Bed 4, which is too narrow for a wheelbarrow.';
    expect(why).toContain(tooNarrow);
    expect(tipWords(tip({ spot: inTheWay }), names).inShort).toBe(
      `Its roof sheds about 2,400 litres in an ordinary year. ${tooNarrow}`,
    );
  });

  it('asks, moves and says where to start', () => {
    const butt = { name: 'Water butt', kind: 'waterbutt' } as const;
    expect(tipWords(tip({ kind: 'link' }), { roof, butt }).title).toBe(
      'Does the shed fill the water butt?',
    );
    expect(tipWords(tip({ kind: 'move', walkNowM: 6.1 }), { roof, butt })).toMatchObject({
      title: 'The water butt could stand nearer to the beds',
      why: 'It stands about 6 m from the beds on average. By the same roof there is a place about 2.5 m from them.',
    });
    expect(tipWords(tip({ kind: 'no-roof', roofId: undefined } as never), {}).inShort).toBe(
      'This place is about 2.5 m from the beds on average. With no roof beside it, you fill it by hand. A small shed would bring about 2,400 litres a year.',
    );
    expect(tipWords(tip({ capacityL: 1000 }), { roof }).title).toBe(
      'Put a 1,000 litre butt by the shed',
    );
    const link = tip({ kind: 'link', stormL: 1080 });
    expect(tipWords(link, { roof, butt }).why).toMatch(
      /about 2,400 litres in an ordinary year, and 1,100 in 10 mm of rain\.$/,
    );
    expect(tipWords(link, { roof, butt, sharers: 'Old butt' }).why).toMatch(
      /in 10 mm of rain\. It would share that with Old butt\.$/,
    );
  });

  it('says why it knows no place', () => {
    const say = (names: Parameters<typeof tipWords>[1]) =>
      tipWords(tip({ spot: undefined } as never), { roof, ...names }).why;
    expect(say({})).toBe(
      'One filling is about 2 good soaks of a bed. There is no room for it there, as the plot is now.',
    );
    expect(say({ hasNoBeds: true })).toBe(
      'Draw your beds first. Then the app can say where it would stand best.',
    );
  });

  it('calls a shed the shed, unless it has a name of its own', () => {
    expect(inWords(roof)).toBe('the shed');
    expect(inWords({ name: 'Old Joe’s hut', kind: 'shed' })).toBe('Old Joe’s hut');
    expect(inWords({ name: 'Water butt', kind: 'waterbutt' })).toBe('the water butt');
    expect(inWords({ name: 'Water butt 2', kind: 'waterbutt' })).toBe('Water butt 2');
    expect(inWords({ name: 'Cold frame', kind: 'coldframe' })).toBe('the cold frame');
  });
});
