import { describe, expect, it } from 'vitest';
import { garlic, leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import { aGrown } from '../model/test-grown';
import { bedThenWords, cropsThen } from './bed-words';

const today = '2027-08-01';
const on = (day: string) => ({ from: day, to: day });
const lettuces = aGrown(
  lettuce,
  { id: 'lettuces', actual: { sowDirect: '2027-03-20', clear: '2027-07-01' } },
  today,
);
const beans = aGrown(
  runnerBean,
  {
    id: 'beans',
    varietyName: 'Moonlight',
    plan: {
      sowDirect: on('2027-05-20'),
      firstHarvest: on('2027-08-08'),
      lastHarvest: on('2027-10-05'),
      clear: on('2027-10-10'),
    },
    actual: { sowDirect: '2027-05-22' },
  },
  today,
);
const bulbs = aGrown(
  garlic,
  {
    id: 'garlic',
    plan: {
      plantOut: on('2027-10-20'),
      firstHarvest: on('2028-06-25'),
      lastHarvest: on('2028-07-05'),
      clear: on('2028-07-05'),
    },
  },
  today,
);
const crowns = aGrown(rhubarb, { id: 'crowns', actual: { plantOut: '2024-11-20' } }, today);

describe('the crops of a bed on a day', () => {
  const lines = (day: string, ...all: Parameters<typeof cropsThen>[0]) =>
    cropsThen(all, day).map(({ name, detail }) => `${name}: ${detail}`);

  it('are what stands there, from when to when, and then what comes next', () => {
    expect(lines('2027-06-15', bulbs, beans, lettuces)).toEqual([
      'Runner bean ‘Moonlight’: In the bed from 22 May to about mid Oct. Ready to pick from early Aug to mid Oct.',
      'Lettuce (hearting): In the bed from 20 Mar to 1 Jul. Ready to cut from late May to late Jun.',
      'Garlic: In the bed from about mid Oct to about mid Jul 2028. Ready to lift from early Jun to early Jul.',
    ]);
  });

  it('leave out what is over, and what is more than a year away', () => {
    expect(lines('2027-07-15', beans, lettuces)).toHaveLength(1);
    expect(lines('2026-10-01', bulbs)).toEqual([]);
    expect(lines('2026-11-01', bulbs)).toHaveLength(1);
  });

  it('say a year once, and only if it is not the one that is shown', () => {
    expect(lines('2028-03-01', bulbs)[0]).toMatch(/from about mid Oct 2027 to about mid Jul\./);
    expect(lines('2027-01-15', lettuces)[0]).toMatch(/from 20 Mar to 1 Jul\./);
    expect(lines('2026-12-25', lettuces)[0]).toMatch(/from 20 Mar to 1 Jul 2027\./);
  });

  it('have no end where the crop stays', () => {
    expect(lines('2027-06-15', crowns)[0]).toMatch(/^Rhubarb: In the bed since 20 Nov 2024\./);
    expect(lines('2024-03-01', crowns)[0]).toMatch(/^Rhubarb: In the bed from 20 Nov\./);
  });
});

describe('a bed on a day in one sentence', () => {
  it('names each crop once, and then the ground that is free', () => {
    const more = aGrown(leek, { id: 'leeks', actual: { plantOut: '2027-06-01' } }, today);
    const again = { ...more, planting: { ...more.planting, id: 'more leeks' } };
    expect(bedThenWords([beans, more, again], ['apples'], null, '2027-06-15')).toBe(
      'Growing runner beans, leeks and apples.',
    );
    expect(bedThenWords([more], [], 'about half free, and nothing is planned', '2027-06-15')).toBe(
      'Growing leeks. About half free, and nothing is planned.',
    );
  });

  it('is about the ground alone when nothing stands there', () => {
    expect(bedThenWords([beans], [], 'Free for 6 weeks, until runner beans', '2027-04-08')).toBe(
      'Free for 6 weeks, until runner beans.',
    );
    expect(bedThenWords([], [], null, '2027-04-08')).toBe('Nothing growing.');
  });
});
