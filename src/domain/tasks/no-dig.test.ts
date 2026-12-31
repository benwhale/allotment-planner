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
    /\bcultivat\w*|\b(a|the|your) trench\b/,
    /\b(loosen\w*|break|breaking|turn|turning|work) (up )?(\w+,? ){0,3}(soil|ground|earth|beds?)\b/,
    /\b(soil|ground|earth|beds?) (is |has been )?(loosened|turned|worked|broken) ?(up|over)?\b/,
    /\bturn (it|them) over\b/,
    /\b(work|mix) (it |them )?in(to)? (\w+ ){0,3}(soil|ground|compost|manure)\b/,
    /\b(work|mix) (\w+ ){1,3}into (the |your )?(soil|ground|beds?)\b/,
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

/** The sentences on the pages that speak of digging. */
const diggingIn = (pages: readonly { id: string }[]): string[] =>
  pages.flatMap((page) =>
    textsOf(page)
      .flatMap((text) => text.split(/(?<=\.) /))
      .filter((sentence) => DIGS.test(sentence))
      .map((sentence) => `${page.id}: ${sentence}`),
  );

describe('nothing asks for digging', () => {
  it('and this would find it', () => {
    const asked = [
      'Loosen the soil as deep as the roots will go',
      'Dig in manure',
      'Fork the bed over',
      'Clear grass and turn the soil over',
      'Break up heavy ground',
      'Break the soil up',
      'Loosen stony, heavy soil',
      'Sow once the bed has been turned',
      'Clear the bed and turn it over',
      'Take out a trench',
      'Work in plenty of compost',
      'Mix compost into the soil',
      'Cultivate the bed',
    ];
    for (const text of asked) expect(text).toMatch(DIGS);
    const fine = [
      'Turn the compost',
      'Lift and loosen it where it is',
      'Work in from the edges',
      'Trench celery',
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
      'asparagus: The roots are shallow, so do not hoe or dig.',
      'grazing-rye: It is the slowest to finish off without digging.',
      'jerusalem-artichoke: Cut the stems down and dig tubers as you need them, because they shrivel once lifted.',
      'jerusalem-artichoke: Dig out every tuber',
      'leek: Ease them out with a fork, and leave the rest standing until you need them.',
      'redcurrant: Pick whole strings and strip them with a fork.',
    ]);
  });

  it('on the pages of what can go wrong, apart from taking out a plant that is ill', () => {
    expect(diggingIn(builtInProblems).sort()).toEqual([
      'badgers: Put stout wire mesh round sweetcorn before the cobs fill, dug in at least 50 cm deep.',
      'big-bud-mite: Dig out a bush that is badly affected once it has fruited, because the mite spreads a virus that ruins the crop.',
      'blackleg: Dig up the plant and every tuber under it, and bin them.',
      'cats: Cats digging in beds',
      'crown-rot: Dig the plant out with the soil round it and bin it.',
      'cutworms: Expect more of them where grass has just been dug up.',
      'honey-fungus: Dig out the plant with all the root you can find, and burn or bin it.',
      'late-blight: Dig out every last potato, because the disease winters in tubers left behind.',
      'mint-rust: Dig the clump out with every bit of root and bin it, if you can before the spots turn black, which is when it gets into the soil.',
      'potato-viruses: Dig up potatoes that come up from last year.',
      'potato-viruses: Dig up the worst plants and bin them, wash your hands and tools, and never save the tubers for seed.',
      'reversion: Dig the bush out as soon as you are sure, bin it, and plant a certified one somewhere else.',
      'squirrels: Fruit and cobs taken or half eaten, seeds dug up, and bark stripped from branches.',
      'strawberry-viruses: Dig up the old plants after picking and bin them.',
      'wireworm: Expect it in the first two years after digging up grass, and grow something other than potatoes and carrots there first.',
      'wireworm: There are usually far fewer within two years of digging up the grass.',
    ]);
  });

  it('among the jobs for the soil of a bed, at any time of the year', () => {
    const beds: Bed[] = [aBed('1'), aBed('2'), aBed('3', { soil: 'clay' }), aBed('4')];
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
        const text = `${title}. ${describeReasons(reasons)}`;
        expect(text.replace(/no-dig/gi, '')).not.toMatch(DIGS);
      }
    }
    // It has seen the ones that did ask for it.
    expect([...seen]).toContain('Cut down the green manure in Bed 1');
    expect([...seen].some((title) => title.startsWith('Top up the mulch on'))).toBe(true);
    expect([...seen].some((title) => /^Add (manure|compost) to Bed/.test(title))).toBe(true);
  });
});
