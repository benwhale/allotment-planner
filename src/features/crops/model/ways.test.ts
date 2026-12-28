import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '@/data/crops';
import { daysBetween } from '@/domain/dates';
import { nextStart, referenceFrost } from '@/domain/schedule';
import type { Crop, FrostDates } from '@/domain/types';
import { yearSpans } from '@/ui/year';
import { waysToGrow } from './ways';

const frost = referenceFrost(2027);
const today = '2027-01-10';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const ways = (id: string, on = today, local: FrostDates = frost, varietyId?: string) =>
  waysToGrow({ crop: crop(id), variety: builtInCatalogue.variety(id, varietyId) }, local, on);
const said = (id: string) => ways(id)[0]?.bars.map((b) => `${b.label} ${b.when}`);

describe('the ways of growing a crop', () => {
  it('start with the one that the list and the planting form name', () => {
    for (const each of builtInCrops) {
      const [first] = waysToGrow({ crop: each, variety: undefined }, frost, today);
      const start = nextStart({ crop: each, variety: undefined }, frost, today);
      expect(first?.method.id, each.id).toBe(start.method.id);
      expect(first?.window, each.id).toEqual(start.window);
    }
  });

  it('say when to sow, plant and pick', () => {
    const indoors = ways('leek').find((way) => way.method.id === 'indoor-sow');
    expect(indoors?.bars.map((b) => `${b.label} ${b.when}`)).toEqual([
      'Sow indoors mid Feb to mid Apr',
      'Plant out mid Apr to early Jul',
      'Lift early Aug to late Feb',
    ]);
  });

  it('show the frost that a tender crop waits for', () => {
    const last = ways('courgette')[0]?.bars.at(-1);
    expect(last).toMatchObject({ label: 'Frost', look: 'frost', when: 'mid Oct to mid May' });
    expect(ways('leek')[0]?.bars.some((b) => b.look === 'frost')).toBe(false);
  });

  it('pick what stays for years in its own season, and by variety', () => {
    expect(said('rhubarb')?.at(-1)).toBe('Pull mid Apr to late Jul');
    const early = ways('rhubarb', today, frost, 'timperley-early')[0]?.bars.at(-1);
    expect(early?.when).toBe('mid Mar to mid Jul');
  });

  it('name no months for what goes on nearly all year', () => {
    const all = builtInCrops.flatMap((each) => ways(each.id).flatMap((way) => way.bars));
    const long = all.filter((bar) => bar.when === 'most of the year');
    expect(long.length).toBeGreaterThan(0);
    for (const { windows } of long) {
      expect(windows.every(({ from, to }) => daysBetween(from, to) >= 330)).toBe(true);
    }
  });

  it('say what sowing early or late does to the harvest', () => {
    const wordsFor = (id: string, way: string, on = '2027-01-10') =>
      ways(id, on).find(({ method }) => method.id === way)?.earlyOrLate;
    expect(wordsFor('pea', 'direct-sow')).toBe(
      'Sown in mid Mar, ready about early Jun to early Jul. Sown in mid Jun, ready about mid Sep to early Oct.',
    );
    expect(wordsFor('pea', 'direct-sow', '2027-05-01')).toMatch(/^Sown now, ready about /);
    // Whatever is sown late in its season catches up, or has a season of its own.
    expect(wordsFor('garlic', 'autumn-sets')).toBe(
      'Planted early or late, it is ready at about the same time.',
    );
    // One sown at the end of June is small in September, whatever the plan calls its season.
    expect(wordsFor('kale', 'indoor-sow')).toBeNull();
    expect(wordsFor('brussels-sprouts', 'indoor-sow')).toBeNull();
    expect(wordsFor('winter-cabbage', 'indoor-sow')).toBeNull();
    // Two weeks are no choice, and what stays for years or is dug in has none.
    expect(wordsFor('potato-first-early', 'tubers')).toBeNull();
    expect(wordsFor('pea', 'direct-sow', '2027-06-10')).toBeNull();
    expect(wordsFor('rhubarb', 'crowns')).toBeNull();
    expect(wordsFor('phacelia', 'direct-sow')).toBeNull();
  });

  it('cut down a green manure', () => {
    expect(said('phacelia')?.at(-1)).toMatch(/^Cut down /);
  });

  it('put what the frosts leave no time for after the rest', () => {
    const cold = {
      ...frost,
      lastSafe: '2027-06-20',
      lastGrassSafe: '2027-06-25',
      firstSafe: '2027-09-10',
      firstMedian: '2027-10-10',
    };
    const all = ways('courgette', today, cold);
    // The first is the one that the list names, whatever comes of it.
    expect(all.slice(1).map((way) => way.isTooShort)).toEqual([false, true]);
  });

  it('fit on the chart, for every crop, with dates in words', () => {
    for (const each of builtInCrops) {
      for (const { bars, method } of waysToGrow({ crop: each, variety: undefined }, frost, today)) {
        const name = `${each.id} ${method.id}`;
        expect(bars.length, name).toBeGreaterThan(1);
        expect(new Set(bars.map((b) => b.label)).size, name).toBe(bars.length);
        for (const bar of bars) {
          expect(bar.when, name).toMatch(/^(early|mid|late|most of) /);
          for (const [start, end] of bar.windows.flatMap(yearSpans)) {
            expect(end, name).toBeGreaterThan(start);
          }
        }
      }
    }
  });
});
