import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import { builtInProblems } from '../../data/problems';
import { generalJobs, stepText } from '../../data/tables/general-jobs';
import { conditionTasks } from '../condition';
import { describeReasons } from '../reasons';
import type { Amendment, Bed, Planting } from '../types';
import { aBed } from './test-plot';

/**
 * The plot is not dug (docs/01-product-scope.md §2), so nothing in the app may ask for it. Moving
 * compost from one bay to the next is not digging.
 */
const DIGS = new RegExp(
  [
    /\b(dig|digs|digging|dug|fork|forks|forking|rot[ao]vat\w*|plough\w*|till|tilling)\b/,
    /\b(loosen\w*|break up|turn|turning|work) (\w+ ){0,3}(soil|ground|earth|beds?)\b/,
    /\b(soil|ground|earth|beds?) (is |has been )?(loosened|turned|worked|broken up)\b/,
  ]
    .map(({ source }) => source)
    .join('|'),
  'i',
);

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };

/** Every text in a page, whatever field it is in. */
const textsOf = (value: unknown): string[] => {
  if (typeof value === 'string') return value.startsWith('https:') ? [] : [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(textsOf) : [];
};

/** What the pages say about digging, up to the next comma or full stop. */
const diggingIn = (pages: readonly { id: string }[]): string[] =>
  pages.flatMap((page) =>
    textsOf(page)
      .flatMap((text) => text.split(/[.,] ?/))
      .filter((part) => DIGS.test(part))
      .map((part) => `${page.id}: ${part.trim()}`),
  );

describe('nothing asks for digging', () => {
  it('and this would find it', () => {
    const asked = [
      'Loosen the soil as deep as the roots will go',
      'Dig in manure',
      'Fork the bed over',
      'Clear grass and turn the soil over',
      'Break up heavy ground',
      'Sow once the bed has been turned',
    ];
    for (const text of asked) expect(text).toMatch(DIGS);
    const fine = [
      'Turn the compost',
      'Lift and loosen it where it is',
      'Work in from the edges',
      'Leaves turn brown',
      'Forked roots',
    ];
    for (const text of fine) expect(text).not.toMatch(DIGS);
  });

  it('among the general jobs', () => {
    for (const { id, title, why, how } of generalJobs) {
      for (const text of [title, why, ...how.map(stepText)])
        expect(text.replace(/no-dig/gi, ''), id).not.toMatch(DIGS);
    }
  });

  it('on the pages of the crops, apart from lifting what is in the ground', () => {
    expect(diggingIn(builtInCrops)).toEqual([
      'asparagus: so do not hoe or dig',
      'grazing-rye: It is the slowest to finish off without digging',
      'jerusalem-artichoke: Cut the stems down and dig tubers as you need them',
      'jerusalem-artichoke: Dig out every tuber',
      'leek: Ease them out with a fork',
      'redcurrant: Pick whole strings and strip them with a fork',
    ]);
  });

  it('on the pages of what can go wrong, apart from taking out a plant that is ill', () => {
    expect(diggingIn(builtInProblems).sort()).toEqual([
      'badgers: dug in at least 50 cm deep', // the mesh round it
      'big-bud-mite: Dig out a bush that is badly affected once it has fruited',
      'blackleg: Dig up the plant and every tuber under it',
      'cats: Cats digging in beds',
      'crown-rot: Dig the plant out with the soil round it and bin it',
      'cutworms: Expect more of them where grass has just been dug up',
      'honey-fungus: Dig out the plant with all the root you can find',
      'late-blight: Dig out every last potato',
      'mint-rust: Dig the clump out with every bit of root and bin it',
      'potato-viruses: Dig up potatoes that come up from last year',
      'potato-viruses: Dig up the worst plants and bin them',
      'reversion: Dig the bush out as soon as you are sure',
      'squirrels: seeds dug up',
      'strawberry-viruses: Dig up the old plants after picking and bin them',
      'wireworm: Expect it in the first two years after digging up grass',
      'wireworm: There are usually far fewer within two years of digging up the grass',
    ]);
  });

  it('among the jobs for the soil of a bed, at any time of the year', () => {
    const beds: Bed[] = [aBed('1'), aBed('2'), aBed('3', { soil: 'clay' })];
    const sown = { ...meta, id: 'rye', bedId: '1', date: '2027-09-15' };
    const amendments: Amendment[] = [
      { ...sown, kind: 'green-manure-sown', material: 'Grazing rye' },
      { ...meta, id: 'ph', bedId: '3', date: '2026-10-01', kind: 'ph-test', ph: 5.4 },
    ];
    const potatoes = { from: '2028-04-10', to: '2028-04-30' };
    const planting = (id: string, cropId: string, bedId: string): Planting => ({
      ...meta,
      id,
      plotId: 'plot',
      bedId,
      cropId,
      methodId: 'tubers',
      layout: 'rows',
      seasonYear: 2028,
      plan: { plantOut: potatoes },
      actual: {},
      seed: 1,
    });
    const plantings = [
      planting('a', 'potato-maincrop', '1'),
      planting('b', 'potato-maincrop', '2'),
      planting('c', 'winter-cabbage', '3'),
    ];
    const crops = (id: string) => builtInCrops.find((crop) => crop.id === id);
    const seen = new Set<string>();
    for (let month = 1; month <= 12; month++) {
      const today = `${month < 9 ? 2028 : 2027}-${String(month).padStart(2, '0')}-20`;
      for (const { title, reasons } of conditionTasks(
        { beds, plantings, amendments, crops },
        today,
      )) {
        seen.add(title);
        expect(`${title}. ${describeReasons(reasons)}`).not.toMatch(DIGS);
      }
    }
    // It has seen the ones that did ask for it.
    expect([...seen]).toContain('Cut down the green manure in Bed 1');
    expect([...seen].some((title) => /^Add (manure|compost) to Bed/.test(title))).toBe(true);
  });
});
