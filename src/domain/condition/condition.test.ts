import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import {
  mustCrop,
  starterBeds,
  testAmendment,
  testBed,
  testCrops,
  testPlanting,
} from '../../test/growing';
import { addDays } from '../dates';
import { describeReasons } from '../reasons';
import type { Amendment, Bed, Crop, Planting } from '../types';
import {
  amendmentRules,
  conditionOf,
  conditionRules,
  conditionTasks,
  fullLedger,
  greenManureOn,
  isFresh,
  phFor,
  turnedInOn,
} from '.';

const bed = testBed('bed', { name: 'Bed 4' });
const line = (kind: Amendment['kind'], date: string, over: Partial<Amendment> = {}): Amendment =>
  testAmendment('bed', kind, date, over);

describe('conditionOf', () => {
  const labels = (amendments: Amendment[], today: string, over = {}) =>
    conditionOf({ ...bed, ...over }, amendments, today).badges.map((b) => b.label);

  it('derives badges from the ledger', () => {
    const ledger = [
      line('manure', '2026-11-08'),
      line('covered', '2026-11-20', { cover: 'fleece' }),
      line('lime', '2026-02-01'),
      line('ph-test', '2025-12-01', { ph: 6.1 }),
    ];
    expect(labels(ledger, '2026-12-23')).toEqual(['Covered', "Manured Nov '26", "Limed Feb '26"]);
    // Before those lines, and after they have worn off.
    expect(labels(ledger, '2026-01-10')).toEqual(['pH 6.1']);
    expect(labels(ledger, '2027-12-01')).toEqual(['Covered', "Limed Feb '26"]);
  });

  it('shows what the cover and mulch are, and when they came off', () => {
    const ledger = [
      line('covered', '2027-03-01', { cover: 'cloche' }),
      line('uncovered', '2027-04-20'),
      line('mulch', '2027-05-10', { mulch: 'straw' }),
    ];
    expect(conditionOf(bed, ledger, '2027-04-01').badges).toEqual([
      { kind: 'covered', label: 'Covered', detail: 'With a cloche', since: '2027-03-01' },
    ]);
    expect(labels(ledger, '2027-05-01')).toEqual([]);
    expect(labels(ledger, '2027-06-01')).toEqual(['Straw mulch']);
    // A bed that came with a cover and no ledger still shows it.
    expect(conditionOf({ ...bed, cover: 'mesh' }, [], '2027-05-01').badges[0]).toMatchObject({
      label: 'Covered',
      since: null,
    });
  });

  it('knows that a bed lay open before it was first covered, unless it was added covered', () => {
    const covered = { ...bed, cover: 'fleece' as const };
    const later = line('covered', '2027-03-01', { cover: 'fleece' });
    expect(conditionOf(covered, [later], '2027-01-15').cover).toBe('open');
    expect(conditionOf(covered, [later], '2027-03-01').cover).toBe('fleece');
    const together = { ...later, createdAt: bed.createdAt + 5 };
    expect(conditionOf(covered, [together], '2027-01-15').cover).toBe('fleece');
  });

  it('follows a green manure from sowing until the ground is ready', () => {
    const ledger = [
      line('green-manure-sown', '2026-09-10', { material: 'Grazing rye' }),
      line('green-manure-dug-in', '2027-03-10'),
    ];
    expect(conditionOf(bed, ledger, '2027-01-01').badges).toEqual([
      { kind: 'green-manure', label: 'Green manure', detail: 'Grazing rye', since: '2026-09-10' },
    ]);
    expect(conditionOf(bed, ledger, '2027-03-20').badges).toEqual([
      {
        kind: 'green-manure',
        label: 'Resting until Wed 21 Apr',
        detail: 'Green manure cut down',
        since: '2027-03-10',
      },
    ]);
    expect(labels(ledger, '2027-04-21')).toEqual([]);
    // With no end on record it is taken as gone after a year.
    expect(labels(ledger.slice(0, 1), '2027-09-09')).toEqual(['Green manure']);
    expect(labels(ledger.slice(0, 1), '2027-09-10')).toEqual([]);
    // Nobody has to have logged the sowing.
    expect(labels(ledger.slice(1), '2027-03-20')).toEqual(['Resting until Wed 21 Apr']);
    // Whoever dug it in has the ground back sooner.
    const dug = [line('green-manure-sown', '2026-09-10'), line('dug', '2027-03-10')];
    expect(labels(dug, '2027-03-20')).toEqual(['Resting until Wed 7 Apr', "Dug Mar '27"]);
    expect(labels(dug, '2027-05-01')).toEqual(["Dug Mar '27"]);
  });

  it('ignores deleted lines, other beds and the future', () => {
    const ledger = [
      line('manure', '2026-11-08', { deletedAt: 1 }),
      testAmendment('other', 'manure', '2026-11-08'),
      line('manure', '2027-01-08'),
    ];
    expect(labels(ledger, '2026-12-23')).toEqual([]);
  });

  it('forgets a pH test once lime has gone on, and doubts one taken too soon after feeding', () => {
    const test = line('ph-test', '2027-02-01', { ph: 6 });
    expect(conditionOf(bed, [test], '2027-03-01').ph).toMatchObject({ ph: 6, reliable: true });
    const after = [test, line('lime', '2027-02-10')];
    expect(conditionOf(bed, after, '2027-03-01').ph).toBeNull();
    const hasty = [line('compost', '2026-12-20'), test];
    expect(conditionOf(bed, hasty, '2027-03-01').ph).toMatchObject({ reliable: false });
  });

  it('takes a test and lime on one day in the order they were logged', () => {
    const [test, lime] = [line('ph-test', '2027-02-01', { ph: 5.6 }), line('lime', '2027-02-01')];
    expect(conditionOf(bed, [test], '2027-02-01').ph).toMatchObject({ ph: 5.6, reliable: true });
    expect(conditionOf(bed, [test, lime], '2027-02-01').ph).toBeNull();
    // It was right on the day, so it still serves the other beds.
    expect(phFor('other', [test, lime], '2027-02-10')).toMatchObject({ ph: 5.6, elsewhere: true });
    expect(phFor('bed', [test, lime], '2027-02-10')).toBeNull();
  });

  it('says a bed is weedy only where weeding is logged, in the growing season', () => {
    const ledger = [line('weeded', '2027-05-01')];
    const weedy = (today: string, more: Amendment[] = []) =>
      conditionOf(bed, [...ledger, ...more], today).weedy;
    expect(weedy('2027-05-20')).toBe(false);
    expect(weedy('2027-06-10')).toBe(true);
    expect(weedy('2027-06-10', [line('mulch', '2027-05-02', { mulch: 'straw' })])).toBe(false);
    expect(weedy('2027-12-10')).toBe(false);
    expect(weedy('2028-04-10')).toBe(false); // nothing has grown over winter
    expect(conditionOf(bed, [], '2027-06-10').weedy).toBe(false);
  });
});

describe('isFresh', () => {
  const fresh = (material: string, over: Partial<Amendment> = {}) =>
    isFresh(line('manure', '2027-01-01', { material, ...over }));

  it('takes the tick before the words', () => {
    expect(fresh('Well-rotted', { fresh: true })).toBe(true);
  });

  it.each([
    ['Well-rotted horse manure', false],
    ['Rotted down', false],
    ['aged chicken pellets', false],
    ['not fresh', false],
    ['Fresh from the stables', true],
    ['unrotted horse manure', true],
    ['not well rotted yet', true],
    ['part-rotted', true],
    ['partially rotted', true],
    ['not fully rotted', true],
    ['not yet rotted', true],
    ['2 weeks old', true],
    ['Freshly collected', true],
    ['Rotted for 2 years', false],
    ['3 years old', false],
    ['Horse', undefined],
    ['Packaged, from a managed stable', undefined],
  ])('reads "%s"', (material, expected) => {
    expect(fresh(material)).toBe(expected);
  });
});

describe('conditionRules', () => {
  const rules = (cropId: string, date: string, ledger: Amendment[]) =>
    conditionRules(bed, ledger, mustCrop(cropId), date);
  const brief = (cropId: string, date: string, ledger: Amendment[]) =>
    rules(cropId, date, ledger).map((a) => `${a.level} ${a.rule}`);

  it('keeps carrots off a bed manured this winter, and says until when', () => {
    const winter = [line('manure', '2026-11-08')];
    expect(rules('carrot', '2027-04-10', winter)).toEqual([
      {
        rule: 'fresh-manure',
        level: 'caution',
        title: 'Manured recently',
        reasons: [
          { kind: 'amendment', amendment: 'manure', date: '2026-11-08' },
          { kind: 'text', text: 'Roots fork in recently manured ground' },
        ],
        until: '2027-05-10',
      },
    ]);
    // The year before is best, so it is still worth a word, but not for what is no root.
    expect(rules('carrot', '2027-05-10', winter)).toMatchObject([
      {
        level: 'tip',
        title: 'Manured in the last year',
        reasons: [{ kind: 'amendment' }, { text: expect.stringMatching(/, unless it was well/) }],
        until: '2027-11-08',
      },
    ]);
    expect(brief('carrot', '2027-11-08', winter)).toEqual([]);
    expect(brief('onion', '2027-05-10', winter)).toEqual([]);
  });

  it('is stricter about fresh manure, and lets rotted manure lie on the surface', () => {
    const fresh = [line('manure', '2026-11-08', { fresh: true })];
    expect(brief('parsnip', '2027-06-01', fresh)).toEqual(['avoid fresh-manure']);
    expect(brief('parsnip', '2027-11-08', fresh)).toEqual([]);
    const rotted = line('manure', '2027-02-01', { fresh: false });
    expect(brief('carrot', '2027-04-10', [rotted])).toEqual([]);
    expect(brief('carrot', '2027-04-10', [rotted, line('dug', '2027-02-02')])).toEqual([
      'caution fresh-manure',
    ]);
  });

  it('remembers fresh manure under a later layer of rotted', () => {
    const ledger = [
      line('manure', '2026-11-08', { fresh: true }),
      line('manure', '2027-02-10', { fresh: false }),
    ];
    expect(rules('carrot', '2027-04-10', ledger)).toMatchObject([
      { level: 'avoid', until: '2027-11-08' },
    ]);
    expect(rules('lettuce', '2027-04-10', ledger)).toMatchObject([
      { level: 'avoid', until: '2027-05-10' },
    ]);
  });

  it('warns about fresh manure under other crops, most of all salads', () => {
    const fresh = [line('manure', '2027-03-01', { fresh: true })];
    expect(brief('lettuce', '2027-05-01', fresh)).toEqual(['avoid fresh-manure']);
    expect(brief('courgette', '2027-05-25', fresh)).toEqual(['caution fresh-manure']);
    expect(brief('courgette', '2027-05-25', [line('manure', '2027-03-01')])).toEqual([]);
  });

  it('asks for a pH test, then for lime if brassicas need it', () => {
    const fed = line('compost', '2026-10-01');
    expect(brief('cabbage', '2027-06-01', [fed])).toEqual(['tip lime-first']);
    const acid = [fed, line('ph-test', '2027-01-05', { ph: 5.9 })];
    const [first] = rules('cabbage', '2027-06-01', acid);
    expect(first).toMatchObject({ rule: 'lime-first', level: 'caution', action: 'lime' });
    expect(describeReasons(first?.reasons ?? [])).toBe(
      "pH tested in Jan '27. pH 5.9, and it likes 6.5 or more. Lime also helps to hold off clubroot.",
    );
    expect(brief('cabbage', '2027-06-01', [...acid, line('lime', '2027-01-20')])).toEqual([]);
    const sweet = [fed, line('ph-test', '2027-01-05', { ph: 6.8 })];
    expect(brief('cabbage', '2027-06-01', sweet)).toEqual([]);
  });

  it('does not act on a pH test that was taken too soon', () => {
    const hasty = [line('compost', '2026-12-20'), line('ph-test', '2027-01-05', { ph: 5.9 })];
    expect(rules('cabbage', '2027-06-01', hasty)[0]).toMatchObject({
      level: 'tip',
      action: 'ph-test',
    });
  });

  it('keeps lime away from potatoes', () => {
    const limed = [line('lime', '2026-12-01'), line('manure', '2026-08-01')];
    expect(brief('potato', '2027-04-01', limed)).toEqual(['caution limed-potatoes']);
    expect(brief('tomato', '2027-06-01', limed)).toEqual([]);
  });

  it('notices soil outside the range a crop likes', () => {
    const alkaline = [line('ph-test', '2027-01-05', { ph: 7.4 }), line('manure', '2027-02-01')];
    expect(brief('potato', '2027-04-01', alkaline)).toEqual(['caution too-alkaline']);
  });

  it('asks for a pH test before a crop that needs acid soil', () => {
    const blueberry = { ...mustCrop('tomato'), ph: [4, 5.5] as [number, number] };
    const [advice] = conditionRules(bed, [], blueberry, '2027-04-01');
    expect(advice).toMatchObject({ level: 'caution', action: 'ph-test' });
    expect(describeReasons(advice?.reasons ?? [])).toBe(
      'It needs a pH of 5.5 or less, and there is no recent test on record.',
    );
    const acid = [line('ph-test', '2027-01-05', { ph: 5.2 })];
    expect(conditionRules(bed, acid, blueberry, '2027-04-01').map((a) => a.level)).toEqual(['tip']);
  });

  it('waits for a green manure', () => {
    const sown = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
    expect(rules('beetroot', '2027-04-20', [sown])[0]).toMatchObject({
      rule: 'green-manure-growing',
      title: 'Cut down the green manure first',
      action: 'green-manure-dug-in',
    });
    const resting = (kind: 'green-manure-dug-in' | 'dug') => {
      const [advice] = rules('beetroot', '2027-04-20', [sown, line(kind, '2027-04-01')]);
      return [advice?.rule, advice?.until, describeReasons(advice?.reasons ?? [])];
    };
    expect(resting('green-manure-dug-in')).toEqual([
      'green-manure-resting',
      '2027-05-13',
      "Green manure cut down in Apr '27. Seeds and young plants struggle in it for about 6 weeks.",
    ]);
    expect(resting('dug')).toEqual([
      'green-manure-resting',
      '2027-04-29',
      "Dug in Apr '27. Seeds and young plants struggle in it for about 4 weeks.",
    ]);
    const cut = [sown, line('green-manure-dug-in', '2027-04-01')];
    expect(brief('beetroot', '2027-05-13', cut)).toEqual([]);
  });

  it('suggests feeding for hungry crops, with compost where lime is involved', () => {
    expect(rules('courgette', '2027-06-01', [])[0]).toMatchObject({
      rule: 'feed-first',
      level: 'tip',
      action: 'manure',
    });
    const limed = [line('lime', '2027-04-20')];
    expect(rules('courgette', '2027-06-01', limed)[0]).toMatchObject({ action: 'compost' });
    expect(brief('courgette', '2027-06-01', [line('manure', '2026-11-08')])).toEqual([]);
    const mulched = [line('mulch', '2026-11-08', { mulch: 'compost' })];
    expect(brief('courgette', '2027-06-01', mulched)).toEqual([]);
    expect(brief('onion', '2027-04-01', [])).toEqual([]);
  });

  it('feeds courgettes plant by plant, and says that beans want the water and not the food', () => {
    const inLibrary = (id: string) =>
      conditionRules(bed, [], builtInCatalogue.crop(id) as Crop, '2027-06-01');
    const [courgette] = inLibrary('courgette');
    expect(courgette?.title).toBe('First add a bucketful of manure or compost for each plant');
    const [beans] = inLibrary('runner-bean');
    expect(beans?.title).toBe('Add manure or compost first');
    expect(beans?.reasons.at(-1)).toMatchObject({
      text: 'It likes rich soil that holds water, and there is no manure or compost on record',
    });
    const [corn] = inLibrary('sweetcorn');
    expect(corn?.reasons.at(-1)).toMatchObject({
      text: expect.stringMatching(/^A hungry crop/),
    });
  });

  it('puts the most serious first', () => {
    const ledger = [
      line('manure', '2027-03-01', { fresh: true }),
      line('green-manure-sown', '2027-02-01'),
    ];
    expect(brief('lettuce', '2027-05-01', ledger)).toEqual([
      'avoid fresh-manure',
      'caution green-manure-growing',
    ]);
  });
});

describe('amendmentRules', () => {
  const rules = (kind: Amendment['kind'], date: string, ledger: Amendment[], next: string[] = []) =>
    amendmentRules(kind, bed, ledger, date, next.map(mustCrop));

  it('keeps lime and manure three months apart, both ways round', () => {
    const manured = [line('manure', '2026-11-08')];
    expect(rules('lime', '2027-01-15', manured)).toMatchObject([
      { rule: 'lime-and-manure', level: 'caution', until: '2027-02-06' },
    ]);
    expect(rules('lime', '2027-02-06', manured)).toEqual([]);
    expect(rules('manure', '2027-01-15', [line('lime', '2026-12-01')])).toHaveLength(1);
    // Manure that is already planned for next month counts as well.
    expect(rules('lime', '2026-10-20', manured)).toHaveLength(1);
    expect(rules('compost', '2027-01-15', [line('lime', '2026-12-01')])).toEqual([]);
  });

  it('speaks up for what is due to grow there', () => {
    expect(rules('lime', '2027-01-15', [], ['potato'])).toMatchObject([{ rule: 'limed-potatoes' }]);
    expect(rules('manure', '2027-01-15', [], ['onion', 'carrot'])).toMatchObject([
      { rule: 'fresh-manure', title: 'Carrot is due here' },
    ]);
    expect(rules('manure', '2027-01-15', [], ['potato'])).toEqual([]);
  });

  it('says when lime is not needed, or a pH test will mislead', () => {
    const sweet = [line('ph-test', '2026-12-01', { ph: 6.9 })];
    expect(rules('lime', '2027-01-15', sweet)).toMatchObject([{ rule: 'lime-not-needed' }]);
    expect(rules('ph-test', '2027-01-15', [line('lime', '2026-12-01')])).toMatchObject([
      { rule: 'ph-unsettled', until: '2027-03-01' },
    ]);
  });
});

describe('fullLedger', () => {
  it('turns green manure plantings into ledger lines', () => {
    const plantings = [
      testPlanting('bed', 'phacelia', 2027, {
        failed: true,
        actual: { sowDirect: '2027-04-10' },
      }),
      testPlanting('bed', 'mustard', 2027, {
        actual: { sowDirect: '2027-08-01', clear: '2027-10-10' },
      }),
      testPlanting('bed', 'cabbage', 2027, { actual: { sowDirect: '2027-08-01' } }),
      testPlanting('bed', 'phacelia', 2027),
    ];
    expect(fullLedger({ beds: [bed], plantings, amendments: [], crops: testCrops })).toMatchObject([
      { bedId: 'bed', kind: 'green-manure-sown', date: '2027-08-01', material: 'Mustard' },
      { bedId: 'bed', kind: 'green-manure-dug-in', date: '2027-10-10' },
    ]);
  });

  const rye = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
  const potatoes = (plantOut: string, over: Partial<Planting> = {}) =>
    testPlanting('bed', 'potato', 2027, { actual: { plantOut }, ...over });
  const ends = (plantings: Planting[], lines = [rye]) =>
    fullLedger({ beds: [bed], plantings, amendments: lines, crops: testCrops })
      .filter((a) => a.kind === 'green-manure-dug-in')
      .map((a) => a.date);

  it('takes a green manure as gone once the next crop is in', () => {
    expect(ends([potatoes('2027-04-05')])).toEqual(['2027-02-22']);
    // Quick work gets the benefit of the doubt, down to the day after sowing.
    expect(ends([potatoes('2026-09-20')])).toEqual(['2026-09-11']);
    // It was sown under these, or they are only planned, or in another bed.
    expect(ends([potatoes('2026-04-05')])).toEqual([]);
    expect(ends([testPlanting('bed', 'potato', 2027)])).toEqual([]);
    expect(ends([{ ...potatoes('2027-04-05'), bedId: 'other' }])).toEqual([]);
    expect(ends([{ ...potatoes('2027-04-05'), deletedAt: 1 }])).toEqual([]);
    // Digging that was logged wins, also on the day of planting.
    const dug = (date: string) => line('dug', date);
    expect(ends([potatoes('2027-04-05')], [rye, dug('2027-02-20')])).toEqual([]);
    expect(ends([potatoes('2027-04-05')], [rye, dug('2027-04-05')])).toEqual([]);
    // The next green manure takes its place too, however it was recorded.
    const phacelia = testPlanting('bed', 'phacelia', 2027, { actual: { sowDirect: '2027-04-10' } });
    expect(ends([phacelia])).toEqual(['2027-02-27']);
    expect(ends([], [rye, line('green-manure-sown', '2027-04-10')])).toEqual(['2027-02-27']);
  });

  it('does not take work after the next crop for the cutting down', () => {
    const early = potatoes('2027-04-05', {
      actual: { plantOut: '2027-04-05', clear: '2027-08-20' },
    });
    for (const kind of ['dug', 'forked'] as const) {
      const lines = [rye, line(kind, '2027-08-25')];
      expect(ends([early], lines)).toEqual(['2027-02-22']);
      const ledger = fullLedger({
        beds: [bed],
        plantings: [early],
        amendments: lines,
        crops: testCrops,
      });
      expect(turnedInOn(rye, ledger)?.date).toBe('2027-02-22');
      // So the ground does not rest again after the potatoes.
      expect(greenManureOn(ledger, '2027-09-01')).toBeNull();
    }
    // Its own cutting down, logged with the day that somebody thought of it, still counts then.
    const late = line('green-manure-dug-in', '2027-05-01');
    const plot = { beds: [bed], plantings: [early], amendments: [rye, late], crops: testCrops };
    expect(greenManureOn(fullLedger(plot), '2027-05-10')).toMatchObject({ until: '2027-06-12' });
    // In a part of the bed that no crop needed, it stood until somebody did dig.
    const half = potatoes('2027-04-05', { region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 } });
    expect(ends([half], [rye, line('dug', '2027-08-25')])).toEqual([]);
  });

  it('lets it stand beside a crop in part of the bed', () => {
    // The bed is 300 cm long.
    const strip = (x: number, w: number) => ({ type: 'rect' as const, x, y: 0, w, h: 120 });
    const first = potatoes('2027-04-05', { region: strip(0, 150) });
    expect(ends([first])).toEqual([]);
    // Another crop in the same half changes nothing, but one in the other half does.
    const again = potatoes('2027-07-20', { region: strip(0, 140) });
    const beside = potatoes('2027-06-01', { region: strip(150, 150) });
    expect(ends([first, again])).toEqual([]);
    expect(ends([first, beside])).toEqual(['2027-04-20']);
    // One that needs most of the bed is enough by itself, wherever the others were.
    const most = potatoes('2027-10-15', { region: strip(0, 270) });
    expect(ends([most])).toEqual(['2027-09-03']);
    expect(ends([first, most])).toEqual(['2027-09-03']);

    // One that was added as a planting has ground of its own.
    const mustard = testPlanting('bed', 'mustard', 2027, {
      region: strip(0, 100),
      actual: { sowDirect: '2026-09-10' },
    });
    expect(ends([mustard, potatoes('2027-04-05', { region: strip(0, 90) })], [])).toHaveLength(1);
    expect(ends([mustard, potatoes('2027-04-05', { region: strip(100, 200) })], [])).toEqual([]);

    // Sown beside leeks, it only has the other half to lose.
    const leeks = (over: Partial<Planting>) =>
      testPlanting('bed', 'leek', 2026, { region: strip(0, 150), ...over });
    const standing = leeks({ actual: { plantOut: '2026-06-20' } });
    expect(ends([standing, beside])).toEqual(['2027-04-20']);
    expect(ends([standing, first])).toEqual([]);
    expect(ends([leeks({}), beside])).toEqual(['2027-04-20']);
    // These had gone by then, or went in later, or died.
    const gone = { plantOut: '2026-06-20', clear: '2026-09-01' };
    expect(ends([leeks({ actual: gone }), beside])).toEqual([]);
    const plan = { plantOut: { from: '2027-08-01', to: '2027-08-08' } };
    expect(ends([leeks({ plan }), beside])).toEqual([]);
    expect(ends([{ ...standing, failed: true }, beside])).toEqual([]);
    // The last of it was picked, though nobody said that the ground was cleared.
    const picked = { plantOut: '2026-06-20', lastHarvest: '2026-09-01' };
    expect(ends([leeks({ actual: picked }), beside])).toEqual([]);
    // Nor did anybody for these, but they are two years old.
    const old = testPlanting('bed', 'leek', 2025, {
      region: strip(0, 150),
      actual: { plantOut: '2025-04-10' },
    });
    expect(ends([old, beside])).toEqual([]);
  });

  it('takes a green manure to be among standing crops that leave next to nothing free', () => {
    const strip = (x: number, w: number) => ({ type: 'rect' as const, x, y: 0, w, h: 120 });
    const corn = (w: number) =>
      testPlanting('bed', 'sweetcorn', 2026, {
        region: strip(0, w),
        actual: { plantOut: '2026-05-20', clear: '2026-09-30' },
      });
    const garlic = (x: number, w: number) =>
      testPlanting('bed', 'garlic', 2027, {
        region: strip(x, w),
        actual: { plantOut: '2026-11-10' },
      });
    for (const w of [300, 280]) {
      expect(ends([corn(w), garlic(0, 60)])).toEqual([]);
      expect(ends([corn(w), garlic(0, 240)])).toEqual(['2026-09-29']);
    }
    // With a fifth of the bed free, that is where it was sown.
    expect(ends([corn(240), garlic(0, 240)])).toEqual([]);
    expect(ends([corn(240), garlic(240, 60)])).toEqual(['2026-09-29']);
  });

  it('takes a green manure that was added as a planting to be where the user put it', () => {
    const strip = (x: number, w: number) => ({ type: 'rect' as const, x, y: 0, w, h: 120 });
    const phacelia = (region?: ReturnType<typeof strip>) =>
      testPlanting('bed', 'phacelia', 2026, { region, actual: { sowDirect: '2026-07-01' } });
    const crop = (region: ReturnType<typeof strip>, wentIn: string, due = wentIn) =>
      testPlanting('bed', 'leek', 2026, {
        region,
        plan: { plantOut: { from: due, to: due } },
        actual: { plantOut: wentIn },
      });
    // Under what stood there already.
    const corn = crop(strip(0, 240), '2026-05-20');
    expect(ends([phacelia(), corn, crop(strip(0, 240), '2026-11-10')], [])).toEqual(['2026-09-29']);
    expect(ends([phacelia(), corn, crop(strip(240, 60), '2026-11-10')], [])).toEqual([]);
    // Something that takes most of it ends it, however soon that comes, and whenever it was due.
    for (const due of ['2026-06-20', '2026-07-01', '2026-07-10', '2026-09-20']) {
      expect(ends([phacelia(), crop(strip(0, 200), '2026-07-10', due)], [])).toEqual([
        '2026-07-02',
      ]);
      expect(ends([phacelia(), crop(strip(0, 170), '2026-07-10', due)], [])).toEqual([]);
    }
    const part = phacelia(strip(0, 100));
    expect(ends([part, crop(strip(0, 85), '2026-07-10')], [])).toEqual(['2026-07-02']);
    expect(ends([part, crop(strip(100, 200), '2026-07-10')], [])).toEqual([]);
  });

  it('takes a green manure to be beside a crop that came too soon after it', () => {
    const strip = (x: number, w: number) => ({ type: 'rect' as const, x, y: 0, w, h: 120 });
    // Sown on 10 September, so nothing can follow it until eight weeks after that.
    const garlic = (day: string, w: number, due = day) =>
      testPlanting('bed', 'garlic', 2027, {
        region: strip(0, w),
        plan: { plantOut: { from: due, to: due } },
        actual: { plantOut: day },
      });
    for (const day of ['2026-09-11', '2026-09-20', '2026-10-22', '2026-11-05']) {
      expect(ends([garlic(day, 200)])).toEqual([]);
      // It took the place of the green manure if it left next to nothing of the bed.
      expect(ends([garlic(day, 280)])).toHaveLength(1);
      expect(ends([garlic(day, 300)])).toHaveLength(1);
    }
    expect(ends([garlic('2026-11-06', 200)])).toEqual(['2026-09-25']);
    // It goes by when the crop was due as well, however late or soon it went in.
    expect(ends([garlic('2026-11-20', 200, '2026-09-05')])).toEqual([]);
    expect(ends([garlic('2026-11-20', 200, '2026-09-20')])).toEqual([]);
    expect(ends([garlic('2026-09-20', 200, '2026-11-20')])).toEqual([]);
    // But not when that plan was over before the sowing.
    const lettuce = (wentIn: string) =>
      testPlanting('bed', 'lettuce', 2026, {
        region: strip(0, 200),
        plan: {
          plantOut: { from: '2026-06-10', to: '2026-06-10' },
          clear: { from: '2026-08-05', to: '2026-08-05' },
        },
        actual: { plantOut: wentIn },
      });
    expect(ends([lettuce('2026-11-05')])).toEqual([]);
    expect(ends([lettuce('2026-11-06')])).toEqual(['2026-09-25']);
    // Two that leave nothing between them took its place as well.
    const beans = testPlanting('bed', 'broad-bean', 2027, {
      region: strip(200, 100),
      actual: { sowDirect: '2026-10-01' },
    });
    expect(ends([garlic('2026-09-20', 200), beans])).toEqual(['2026-09-11']);
    // And so did one in all that the standing crops had left.
    const corn = testPlanting('bed', 'sweetcorn', 2026, {
      region: strip(100, 200),
      actual: { plantOut: '2026-05-20', clear: '2026-10-10' },
    });
    expect(ends([corn, garlic('2026-09-20', 100)])).toEqual(['2026-09-11']);
  });
});

describe('conditionTasks', () => {
  // One that is not no-dig, so that the yearly top-up is no part of it. That has tests of its own.
  const bed = testBed('bed', { name: 'Bed 4', noDig: false });
  const tasks = (
    today: string,
    plantings: Planting[],
    amendments: Amendment[] = [],
    beds = [bed],
  ) =>
    conditionTasks({ beds, plantings, amendments, crops: testCrops }, today).map((t) => ({
      title: t.title,
      from: t.window.from,
      to: t.window.to,
      why: describeReasons(t.reasons),
      action: t.action && 'amendment' in t.action ? t.action.amendment : undefined,
      key: t.key,
    }));
  const planned = (cropId: string, from: string, to: string, over: Partial<Planting> = {}) =>
    testPlanting('bed', cropId, Number(to.slice(0, 4)), {
      plan: { plantOut: { from, to: from }, clear: { from: to, to } },
      ...over,
    });

  it('manures for potatoes over winter, once', () => {
    const potatoes = [planned('potato', '2027-04-05', '2027-07-20')];
    const [job, ...others] = tasks('2026-12-23', potatoes);
    expect(job).toMatchObject({
      title: 'Add manure to Bed 4',
      from: '2026-12-23',
      to: '2027-03-22',
      action: 'manure',
      why: 'Potato goes in here in early Apr. A hungry crop, and there is no manure or compost on record. Garden compost does as well.',
    });
    // Manure covers the soil too, so there is no second job for that.
    expect(others).toEqual([]);
    expect(tasks('2026-12-24', potatoes, [line('manure', '2026-12-23')])).toEqual([]);
  });

  it('waits for the bed to empty, and says nothing when nobody knows when that is', () => {
    const leeks = (over: Partial<Planting>) => testPlanting('bed', 'leek', 2026, over);
    const potatoes = planned('potato', '2027-04-05', '2027-07-20');
    const known = leeks({
      actual: { plantOut: '2026-07-01' },
      plan: { clear: { from: '2027-02-10', to: '2027-02-20' } },
    });
    expect(tasks('2026-12-23', [known, potatoes])).toMatchObject([
      { title: 'Add manure to Bed 4', from: '2027-02-20', to: '2027-03-22' },
    ]);
    expect(tasks('2026-12-23', [leeks({}), potatoes])).toEqual([]);
  });

  it('holds manure back on sandy soil until late winter', () => {
    const potatoes = [planned('potato', '2027-04-05', '2027-07-20')];
    expect(tasks('2026-12-23', potatoes, [], [{ ...bed, soil: 'sand' }])).toMatchObject([
      { title: 'Cover Bed 4 for the winter' },
      { title: 'Add manure to Bed 4', from: '2027-02-01' },
    ]);
  });

  it('chooses compost when roots share the bed', () => {
    const shared = [
      planned('courgette', '2027-06-01', '2027-10-10'),
      planned('carrot', '2027-04-10', '2027-05-20'),
    ];
    const compost = tasks('2027-02-20', shared).find((t) => t.action === 'compost');
    // Before the carrots go in, because there is no time between the two.
    expect(compost).toMatchObject({
      title: 'Add compost to Bed 4',
      from: '2027-02-20',
      to: '2027-03-27',
    });
    expect(compost?.why).toMatch(
      /Not manure, because Carrot is planned here too\. Leave it on the surface/,
    );
  });

  it('tests the soil for brassicas, then limes if it is acid', () => {
    const cabbages = [planned('cabbage', '2027-06-10', '2027-10-10')];
    const fed = line('compost', '2026-11-01');
    // Three months after the compost, because a test before then misleads.
    expect(tasks('2026-12-23', cabbages, [fed])).toMatchObject([
      {
        title: 'Test the soil pH in Bed 4',
        from: '2027-01-30',
        to: '2027-02-28',
        action: 'ph-test',
      },
    ]);
    const acid = line('ph-test', '2027-02-10', { ph: 5.8 });
    expect(tasks('2027-02-12', cabbages, [fed, acid])).toMatchObject([
      { title: 'Lime Bed 4', from: '2027-02-12', to: '2027-02-28', action: 'lime' },
    ]);
    // Missed in winter: there is still time until six weeks before planting, and then there is not.
    expect(tasks('2027-03-20', cabbages, [fed, acid])).toMatchObject([{ to: '2027-04-29' }]);
    // After that it is late, and says so.
    const late = tasks('2027-05-01', cabbages, [fed, acid]);
    expect(late).toMatchObject([{ title: 'Lime Bed 4', from: '2027-05-01', to: '2027-06-03' }]);
    expect(late[0]?.why).toMatch(/Lime works slowly, so the sooner the better/);
    expect(tasks('2027-06-04', cabbages, [fed, acid])).toEqual([]);
  });

  it('limes after early potatoes and not before them, and still manures for the potatoes', () => {
    const acid = line('ph-test', '2026-12-01', { ph: 5.6 });
    const plan = [
      planned('potato', '2027-04-05', '2027-06-20'),
      planned('purple-sprouting-broccoli', '2027-07-01', '2028-05-01'),
    ];
    expect(tasks('2026-12-23', plan, [acid])).toMatchObject([
      { title: 'Add manure to Bed 4', from: '2026-12-23', to: '2027-03-22' },
      { title: 'Lime Bed 4', from: '2027-06-20', to: '2027-06-24' },
    ]);
  });

  it('keeps lime off a bed with potatoes in any part of it', () => {
    const acid = line('ph-test', '2026-12-01', { ph: 5.6 });
    const half = (x: number) => ({ type: 'rect' as const, x, y: 0, w: 150, h: 120 });
    const beside = [
      testPlanting('bed', 'potato', 2027, {
        region: half(0),
        actual: { plantOut: '2027-04-05' },
        plan: { clear: { from: '2027-06-20', to: '2027-06-20' } },
      }),
      planned('cabbage', '2027-06-10', '2027-10-10', { region: half(150) }),
      planned('purple-sprouting-broccoli', '2027-08-10', '2028-04-10', { region: half(0) }),
    ];
    const lime = tasks('2027-04-20', beside, [acid]).filter((t) => t.action === 'lime');
    expect(lime).toMatchObject([{ from: '2027-06-20', to: '2027-06-29' }]);
    expect(lime[0]?.why).toMatch(/^Purple sprouting broccoli goes in here/);
  });

  it('stops liming a year before potatoes', () => {
    const acid = line('ph-test', '2026-12-01', { ph: 5.6 });
    const cabbages = planned('cabbage', '2027-06-10', '2027-10-10');
    const potatoes = (from: string) => planned('potato', from, '2028-09-10');
    const lime = (today: string, plan: Planting[], lines: Amendment[]) =>
      tasks(today, plan, lines).filter((t) => t.action === 'lime');
    const early = [cabbages, potatoes('2028-04-05')];
    expect(lime('2027-03-20', early, [acid])).toMatchObject([{ to: '2027-04-06' }]);
    // The wait after manure can use up what is left of the time.
    const manured = [acid, line('manure', '2027-02-02')];
    expect(lime('2027-03-20', [cabbages], manured)).toMatchObject([{ from: '2027-05-03' }]);
    expect(lime('2027-03-20', [cabbages, potatoes('2028-04-25')], manured)).toEqual([]);
  });

  it('never asks for lime and manure within three months of each other', () => {
    const acid = line('ph-test', '2026-12-01', { ph: 5.6 });
    const half = (x: number) => ({ type: 'rect' as const, x, y: 0, w: 150, h: 120 });
    const shared = [
      planned('courgette', '2027-06-01', '2027-10-10', { region: half(0) }),
      planned('cabbage', '2027-06-10', '2027-10-10', { region: half(150) }),
    ];
    const inTurn = [
      planned('sweetcorn', '2027-05-20', '2027-09-15'),
      planned('cabbage', '2027-11-10', '2028-05-10'),
    ];
    for (const plan of [shared, inTurn]) {
      const titles = tasks('2026-12-23', plan, [acid]).map((t) => t.title);
      expect(titles).toContain('Lime Bed 4');
      expect(titles).toContain('Add compost to Bed 4');
    }
  });

  it('mentions lime only where there is some', () => {
    // A little under what leeks like, which is within the error of a home test.
    const plan = [planned('leek', '2027-06-10', '2027-12-10')];
    const slightly = line('ph-test', '2026-12-01', { ph: 6.2 });
    expect(tasks('2026-12-23', plan, [slightly])).toMatchObject([{ title: 'Add manure to Bed 4' }]);
    // Well under it, the lime is on the list too.
    const acid = line('ph-test', '2026-12-01', { ph: 5.6 });
    expect(tasks('2026-12-23', plan, [acid]).map((t) => t.title)).toEqual([
      'Lime Bed 4',
      'Add compost to Bed 4',
    ]);
    // It is too late to lime for these cabbages, with potatoes to follow, so nothing rules manure out.
    const between = [
      planned('cabbage', '2027-06-10', '2027-10-10'),
      planned('potato', '2028-04-05', '2028-07-20'),
    ];
    const [feed, ...others] = tasks('2027-04-20', between, [acid]);
    expect(feed?.title).toBe('Add manure to Bed 4');
    expect(feed?.why).not.toMatch(/lime/i);
    expect(others).toEqual([]);
  });

  it('keeps manure away from roots, and not from garlic that goes in much later', () => {
    const potatoes = planned('potato', '2027-04-05', '2027-07-20');
    const garlic = planned('garlic', '2027-10-15', '2028-07-10');
    expect(tasks('2026-12-23', [potatoes, garlic])[0]?.title).toBe('Add manure to Bed 4');
    const early = planned('garlic', '2027-08-25', '2028-07-10');
    expect(tasks('2026-12-23', [potatoes, early])[0]?.title).toBe('Add compost to Bed 4');
  });

  it('does not wait for ever for a crop that nobody logged as gone', () => {
    // As the starter plot has them: a planting date and nothing else.
    const leeks = testPlanting('bed', 'leek', 2026, { actual: { plantOut: '2026-06-25' } });
    expect(tasks('2026-12-23', [leeks])).toEqual([]);
    expect(tasks('2027-12-23', [leeks])).toMatchObject([{ title: 'Cover Bed 4 for the winter' }]);
    const rhubarb = testPlanting('bed', 'rhubarb', 2026, { actual: { plantOut: '2023-11-15' } });
    expect(tasks('2027-12-23', [rhubarb])).toEqual([]);

    // Garlic stood last winter, so it is not there for this one.
    const garlic = testPlanting('bed', 'garlic', 2027, { actual: { plantOut: '2026-10-15' } });
    const potatoes = planned('potato', '2028-04-05', '2028-07-20');
    expect(tasks('2027-08-20', [garlic, potatoes])).toEqual([]);
    expect(tasks('2027-12-23', [garlic, potatoes])).toMatchObject([
      { title: 'Add manure to Bed 4' },
    ]);
  });

  it('keeps lime three months after manure', () => {
    const cabbages = [planned('cabbage', '2027-06-10', '2027-10-10')];
    const ledger = [line('ph-test', '2026-10-01', { ph: 5.8 }), line('manure', '2026-12-10')];
    expect(tasks('2026-12-23', cabbages, ledger)).toMatchObject([
      { title: 'Lime Bed 4', from: '2027-03-10', to: '2027-04-29' },
    ]);
  });

  it('adds compost and not manure while lime is still working', () => {
    const cabbages = [planned('cabbage', '2027-06-10', '2027-10-10')];
    const tested = line('ph-test', '2026-10-01', { ph: 5.8 });
    const feed = (today: string, limed: string) =>
      tasks(today, cabbages, [tested, line('lime', limed)]).map((t) => t.title);
    expect(feed('2027-01-25', '2027-01-20')).toEqual(['Add compost to Bed 4']);
    expect(feed('2027-03-01', '2026-11-20')).toEqual(['Add manure to Bed 4']);
  });

  it('leaves the soil alone until a green manure is cut down', () => {
    const rye = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
    const potatoes = [planned('potato', '2027-04-05', '2027-07-20')];
    expect(tasks('2026-12-23', potatoes, [rye])).toMatchObject([
      {
        title: 'Cut down the green manure in Bed 4',
        from: '2027-02-08',
        to: '2027-02-22',
        why: 'Potato goes in here in early Apr. Do it before it flowers. Leave it on the bed under cardboard for six to eight weeks before you plant.',
      },
      { title: 'Add manure to Bed 4', from: '2027-02-08', to: '2027-03-22' },
    ]);
  });

  it('is not held up by what grows in the other half of the bed', () => {
    const half = (x: number) => ({ type: 'rect' as const, x, y: 0, w: 150, h: 120 });
    const strawberries = testPlanting('bed', 'rhubarb', 2025, { region: half(0) });
    const potatoes = (x: number) =>
      planned('potato', '2027-04-05', '2027-07-20', { region: half(x) });
    expect(tasks('2026-12-23', [strawberries, potatoes(150)])).toHaveLength(1);
    expect(tasks('2026-12-23', [strawberries, potatoes(0)])).toEqual([]);
  });

  it('asks for one pH test on the plot, and goes by it in the other beds', () => {
    const beds = ['a', 'b', 'c'].map((id) => testBed(id));
    const cabbages = beds.map((b, i) => ({
      ...planned('cabbage', `2027-06-${10 + i}`, '2027-10-10'),
      bedId: b.id,
    }));
    const compost = beds.map((b) => testAmendment(b.id, 'compost', '2026-08-01'));
    const jobs = (more: Amendment[], today = '2026-12-23') =>
      tasks(today, cabbages, [...compost, ...more], beds);
    expect(jobs([])).toMatchObject([{ title: 'Test the soil pH in a' }]);

    expect(jobs([testAmendment('b', 'ph-test', '2026-12-01', { ph: 6.9 })])).toEqual([]);

    const acid = testAmendment('b', 'ph-test', '2026-12-01', { ph: 5.6 });
    const titles = (more: Amendment[]) => jobs(more).map((t) => t.title);
    expect(titles([acid])).toEqual(['Lime a', 'Lime b', 'Lime c']);
    expect(jobs([acid])[0]?.why).toMatch(/pH 5\.6 in another bed, and it likes 6\.5 or more/);
    // Liming the bed that was tested says nothing about the others.
    expect(titles([acid, testAmendment('b', 'lime', '2026-12-10')])).toEqual(['Lime a', 'Lime c']);
    // A test taken too soon after feeding does not count, so it is asked for again.
    const hasty = testAmendment('b', 'ph-test', '2026-08-20', { ph: 5.6 });
    expect(titles([hasty])).toEqual(['Test the soil pH in a']);
  });

  it('cuts down a green manure in time for the next crop, or in spring', () => {
    const rye = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
    expect(tasks('2026-12-23', [], [rye])).toMatchObject([
      { title: 'Cut down the green manure in Bed 4', from: '2027-03-01', to: '2027-04-15' },
    ]);
    const early = [planned('onion', '2027-03-25', '2027-08-01')];
    expect(tasks('2026-12-23', early, [rye])).toMatchObject([
      { from: '2027-01-28', to: '2027-02-11' },
    ]);
    // Late, it stays on the list until it is done.
    expect(tasks('2027-03-20', early, [rye])[0]).toMatchObject({ to: '2027-02-11' });
    expect(tasks('2027-05-20', [], [rye])).toMatchObject([{ to: '2027-04-15' }]);
    expect(tasks('2027-03-20', early, [rye, line('green-manure-dug-in', '2027-02-20')])).toEqual(
      [],
    );
    // Onions in the ground show that somebody did it.
    const onions = testPlanting('bed', 'onion', 2027, { actual: { plantOut: '2027-03-25' } });
    expect(tasks('2027-05-20', [onions], [rye])).toEqual([]);
    // The same goes for one that was added as a planting, which then no longer fills the bed.
    const planted = testPlanting('bed', 'phacelia', 2027, { actual: { sowDirect: '2026-09-10' } });
    const cleared = testPlanting('bed', 'potato', 2027, {
      actual: { plantOut: '2027-04-05', clear: '2027-07-20' },
    });
    expect(tasks('2027-09-05', [planted, cleared])).toMatchObject([
      { title: 'Sow a green manure in Bed 4' },
    ]);
  });

  it('cuts down a green manure early only for a crop that needs its ground', () => {
    const rye = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
    const region = { type: 'rect' as const, x: 0, y: 0, w: 150, h: 120 };
    const beans = (over: Partial<Planting>) =>
      planned('broad-bean', '2026-11-19', '2027-07-10', over);
    const from = (over: Partial<Planting>) => tasks('2026-09-20', [beans(over)], [rye])[0]?.from;
    expect(from({})).toBe('2026-09-24');
    expect(from({ region })).toBe('2027-03-01');
  });

  describe('a green manure in a bed that two crops share', () => {
    const half = (x: number) => ({ type: 'rect' as const, x, y: 0, w: 150, h: 120 });
    const [left, right] = [half(0), half(150)];
    const most = { ...left, w: 280 };
    const [wide, rest] = [
      { ...left, w: 200 },
      { ...left, x: 200, w: 100 },
    ];
    const goesIn = (cropId: string, from: string, region: typeof left) =>
      planned(cropId, from, '2027-09-01', { region });
    const isIn = (cropId: string, plantOut: string, region: typeof left) =>
      testPlanting('bed', cropId, 2027, { region, actual: { plantOut } });
    /** Planted in spring and planned to be out by a day. */
    const over = (cropId: string, by: string, region: typeof left, clear?: string) =>
      planned(cropId, '2026-04-10', by, {
        region,
        actual: { plantOut: '2026-04-10', ...(clear && { clear }) },
      });

    const cutDown = (sown: string, today: string, plantings: Planting[]) =>
      tasks(today, plantings, [line('green-manure-sown', sown)])
        .filter((t) => t.action === 'green-manure-dug-in')
        .map((t) => [t.from, t.to]);

    it.each([
      [
        'for the first of two crops that take it all this autumn',
        { sown: '2026-08-10', today: '2026-08-20' },
        [goesIn('garlic', '2026-10-15', left), goesIn('broad-bean', '2026-11-05', right)],
        ['2026-08-20', '2026-09-03'],
      ],
      [
        'for the second when the first has its half already',
        { sown: '2026-08-10', today: '2026-10-20' },
        [isIn('garlic', '2026-10-15', left), goesIn('broad-bean', '2026-11-05', right)],
        ['2026-09-10', '2026-09-24'],
      ],
      [
        'for the second when the first went in and failed',
        { sown: '2026-08-10', today: '2026-10-20' },
        [
          { ...isIn('garlic', '2026-10-15', left), failed: true },
          goesIn('broad-bean', '2026-11-05', right),
        ],
        ['2026-09-10', '2026-09-24'],
      ],
      [
        'for the second when the first must be in by now, though nobody logged it',
        { sown: '2026-08-10', today: '2027-01-05' },
        [goesIn('garlic', '2026-10-15', left), goesIn('broad-bean', '2027-02-10', right)],
        ['2026-12-16', '2026-12-30'],
      ],
      [
        'for the second when the first has come and gone',
        { sown: '2026-08-10', today: '2026-12-23' },
        [
          testPlanting('bed', 'lettuce', 2026, {
            region: left,
            actual: { plantOut: '2026-09-05', clear: '2026-11-20' },
          }),
          goesIn('broad-bean', '2027-02-10', right),
        ],
        ['2026-12-16', '2026-12-30'],
      ],
      [
        'for the second when the first can stand beside it all winter',
        { sown: '2026-09-10', today: '2026-09-12' },
        [goesIn('garlic', '2026-11-05', left), goesIn('potato', '2027-04-05', right)],
        ['2027-02-08', '2027-02-22'],
      ],
      [
        'for the first of two in spring, though it is a little sooner than it has to go',
        { sown: '2026-09-10', today: '2026-12-23' },
        [goesIn('broad-bean', '2027-02-20', left), goesIn('onion', '2027-03-20', right)],
        ['2026-12-26', '2027-01-09'],
      ],
      [
        'for one in part of the bed once it has to go anyway',
        { sown: '2026-09-10', today: '2026-12-23' },
        [goesIn('broad-bean', '2027-03-05', left)],
        ['2027-01-08', '2027-01-22'],
      ],
      [
        'by its own time when what comes sooner has room beside it',
        { sown: '2026-09-10', today: '2026-12-23' },
        [goesIn('broad-bean', '2027-02-20', left), goesIn('carrot', '2027-06-20', left)],
        ['2027-03-01', '2027-04-15'],
      ],
      [
        'by its own time, also after a crop that nobody logged as cleared',
        { sown: '2026-09-10', today: '2026-12-23' },
        [over('potato', '2026-08-01', left), goesIn('broad-bean', '2027-02-20', right)],
        ['2027-03-01', '2027-04-15'],
      ],
      [
        'for a crop that takes the place of one that nobody logged as cleared',
        { sown: '2026-08-10', today: '2026-08-20' },
        [over('potato', '2026-08-01', most), goesIn('garlic', '2026-10-15', most)],
        ['2026-08-20', '2026-09-03'],
      ],
      [
        'for a crop on its ground, while the one beside it stands',
        { sown: '2026-08-10', today: '2026-08-20' },
        [over('broad-bean', '2026-10-10', left), goesIn('garlic', '2026-10-25', right)],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for a crop on its ground, also once the one beside it is cleared',
        { sown: '2026-08-10', today: '2026-10-12' },
        [
          over('broad-bean', '2026-10-10', left, '2026-10-10'),
          goesIn('garlic', '2026-10-25', right),
        ],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for a crop on its ground, however little of the bed that is',
        { sown: '2026-08-10', today: '2026-08-20' },
        [over('broad-bean', '2026-10-10', wide), goesIn('garlic', '2026-10-25', rest)],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'by its own time when the next crop is where the one beside it was',
        { sown: '2026-08-10', today: '2026-12-20' },
        [
          over('broad-bean', '2026-10-10', wide, '2026-10-10'),
          isIn('garlic', '2026-10-25', wide),
          goesIn('onion', '2027-03-20', wide),
        ],
        ['2027-03-01', '2027-04-15'],
      ],
      [
        'for the crop on its ground, and not for a late one beside it',
        { sown: '2026-08-10', today: '2026-09-20' },
        [
          planned('leek', '2026-08-01', '2027-03-01', { region: left }),
          goesIn('garlic', '2026-10-25', right),
        ],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for the second also while the first is late',
        { sown: '2026-08-10', today: '2026-10-01' },
        [goesIn('garlic', '2026-09-15', left), goesIn('broad-bean', '2026-11-05', right)],
        ['2026-09-10', '2026-09-24'],
      ],
      [
        'for the first when both are late, whichever was added first',
        { sown: '2026-08-10', today: '2026-11-10' },
        [goesIn('broad-bean', '2026-11-05', right), goesIn('garlic', '2026-10-15', left)],
        ['2026-08-20', '2026-09-03'],
      ],
      [
        'by its own time when it was sown where a crop was due that never went in',
        { sown: '2026-08-10', today: '2026-08-20' },
        [planned('leek', '2026-07-29', '2027-03-01', { region: most })],
        ['2027-03-01', '2027-04-15'],
      ],
      [
        'for the crop on its ground when the one beside it went in late',
        { sown: '2026-08-10', today: '2026-08-21' },
        [
          planned('leek', '2026-08-01', '2027-03-01', {
            region: wide,
            actual: { plantOut: '2026-08-20' },
          }),
          goesIn('garlic', '2026-10-25', rest),
        ],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for the crop on its ground when the one beside it went in soon after',
        { sown: '2026-08-10', today: '2026-09-12' },
        [isIn('leek', '2026-09-10', wide), goesIn('garlic', '2026-10-25', rest)],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for the crop on its ground when the one beside it went in soon after, and failed',
        { sown: '2026-08-10', today: '2026-09-05' },
        [
          { ...isIn('leek', '2026-08-20', wide), failed: true },
          goesIn('garlic', '2026-10-25', rest),
        ],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'for the crop on its ground when the one beside it was planned to be over by then',
        { sown: '2026-08-10', today: '2026-09-05' },
        [
          planned('lettuce', '2026-06-10', '2026-08-05', {
            region: wide,
            actual: { plantOut: '2026-08-12' },
          }),
          goesIn('garlic', '2026-10-25', rest),
        ],
        ['2026-08-30', '2026-09-13'],
      ],
      [
        'though another was added beside it later',
        { sown: '2026-09-10', today: '2026-12-23' },
        [
          testPlanting('bed', 'phacelia', 2026, {
            region: left,
            actual: { sowDirect: '2026-10-01' },
          }),
        ],
        ['2027-03-01', '2027-04-15'],
      ],
      [
        'for a crop on the half that a later green manure left',
        { sown: '2026-08-10', today: '2026-10-05' },
        [
          testPlanting('bed', 'phacelia', 2026, {
            region: left,
            actual: { sowDirect: '2026-09-01' },
          }),
          goesIn('broad-bean', '2026-12-01', right),
        ],
        ['2026-10-06', '2026-10-20'],
      ],
    ])('is cut down %s', (_, { sown, today }, plantings, [from, to]) => {
      expect(cutDown(sown, today, plantings)).toEqual([[from, to]]);
    });

    it('is cut down for a crop that takes all of its ground, however soon that comes', () => {
      const beans = over('broad-bean', '2026-10-10', left);
      for (let days = 1; days < 120; days++) {
        const due = addDays('2026-09-01', days);
        const [from, to] = [addDays(due, -56), addDays(due, -42)].map((day) =>
          day > '2026-09-01' ? day : '2026-09-01',
        );
        const garlic = (region?: typeof left) => planned('garlic', due, '2027-07-10', { region });
        for (const crops of [[garlic()], [garlic(most)], [garlic(right), beans]]) {
          expect(cutDown('2026-09-01', '2026-09-02', crops), due).toEqual([[from, to]]);
        }
      }
    });

    it('is cut down at the same time however late the crop beside it is, and whether anyone logs it', () => {
      const garlic = goesIn('garlic', '2026-10-25', rest);
      const days = Array.from({ length: 77 }, (_, i) => addDays('2026-08-10', i));
      for (const due of ['2026-06-01', '2026-07-01', '2026-08-01', '2026-08-15', '2026-09-10']) {
        for (const wentIn of [undefined, due, '2026-08-20', '2026-09-20', '2026-10-15']) {
          for (const today of days) {
            const actual = wentIn && wentIn <= today ? { plantOut: wentIn } : {};
            const leeks = planned('leek', due, '2027-03-01', { region: wide, actual });
            const window = cutDown('2026-08-10', today, [leeks, garlic]);
            expect(window, `${due} ${wentIn} ${today}`).toEqual([['2026-08-30', '2026-09-13']]);
          }
        }
      }
    });

    it('is cut down at the same time once a short crop on its ground is over, logged or not', () => {
      const beans = goesIn('broad-bean', '2026-12-01', right);
      const lettuce = (actual: Planting['actual']) =>
        planned('lettuce', '2026-09-22', '2026-10-25', { region: left, actual });
      for (const today of ['2026-08-11', '2026-09-22', '2026-10-25', '2026-10-26', '2026-11-30']) {
        for (const actual of [{}, { plantOut: '2026-09-22' }, { clear: '2026-10-20' }]) {
          const window = cutDown('2026-08-10', today, [lettuce(actual), beans]);
          expect(window, today).toEqual([['2026-10-06', '2026-10-20']]);
        }
      }
    });

    it('does not hold up the soil jobs beside it', () => {
      const plantings = [
        over('broad-bean', '2026-10-10', wide, '2026-10-10'),
        goesIn('cabbage', '2027-03-10', wide),
      ];
      const amendments = [
        line('green-manure-sown', '2026-08-10'),
        line('ph-test', '2026-08-01', { ph: 5.5 }),
      ];
      const jobs = (list: Planting[]) =>
        tasks('2026-11-10', list, amendments).map((t) => [t.action, t.from, t.to]);
      expect(jobs(plantings)).toEqual([
        ['lime', '2026-11-10', '2027-01-27'],
        ['compost', '2026-11-10', '2027-02-24'],
        ['green-manure-dug-in', '2027-03-01', '2027-04-15'],
      ]);
      // Where it grows, it has to go first.
      expect(jobs([goesIn('cabbage', '2027-03-10', rest)])).toEqual([
        ['green-manure-dug-in', '2027-01-13', '2027-01-27'],
        ['lime', '2027-01-13', '2027-01-27'],
        ['compost', '2027-01-13', '2027-02-24'],
      ]);
    });

    it('holds up the soil jobs on its ground until it is cut down there', () => {
      const cabbage = (due: string, region?: typeof left) =>
        planned('cabbage', due, '2027-08-01', { region });
      const jobs = (sown: string, today: string, ...plantings: Planting[]) =>
        tasks(today, plantings, [
          line('green-manure-sown', sown),
          line('ph-test', '2026-08-01', { ph: 5.5 }),
        ]).map((t) => [t.action, t.from, t.to]);
      // It can stay beside cabbages in a third of the bed until spring, but not under them.
      expect(jobs('2026-08-10', '2026-08-20', cabbage('2026-10-01', rest))).toEqual([
        ['lime', '2026-08-20', '2026-08-20'],
        ['compost', '2026-08-20', '2026-09-17'],
        ['green-manure-dug-in', '2027-03-01', '2027-04-15'],
      ]);
      expect(jobs('2026-08-10', '2026-08-20', cabbage('2026-11-20', rest))).toEqual([
        ['lime', '2026-09-25', '2026-10-09'],
        ['compost', '2026-09-25', '2026-11-06'],
        ['green-manure-dug-in', '2027-03-01', '2027-04-15'],
      ]);
      // Garlic in the rest of the bed needs all of it gone long before the cabbages do.
      const garlic = goesIn('garlic', '2026-10-15', wide);
      expect(jobs('2026-08-10', '2026-08-20', garlic, cabbage('2027-03-10', rest))).toEqual([
        ['green-manure-dug-in', '2026-08-20', '2026-09-03'],
        ['compost', '2026-10-01', '2027-02-24'],
        ['lime', '2026-11-01', '2027-01-27'],
      ]);
      // Here there is no time to wait.
      expect(jobs('2026-08-20', '2026-08-25', cabbage('2026-09-25'))).toEqual([
        ['green-manure-dug-in', '2026-08-20', '2026-08-20'],
        ['lime', '2026-08-25', '2026-09-18'],
        ['compost', '2026-08-25', '2026-09-11'],
      ]);
    });

    it('is not over because the one beside it is', () => {
      const green = (cropId: string, region: typeof left, clear?: string) =>
        testPlanting('bed', cropId, 2026, {
          region,
          plan: { clear: { from: '2027-04-01', to: '2027-04-15' } },
          actual: { sowDirect: '2026-08-10', ...(clear && { clear }) },
        });
      const phacelia = green('phacelia', right);
      const mustard = green('mustard', left, '2026-11-10');
      const badges = (...plantings: Planting[]) => {
        const ledger = fullLedger({ beds: [bed], plantings, amendments: [], crops: testCrops });
        return conditionOf(bed, ledger, '2026-11-20').badges.map((b) => b.label);
      };
      expect(badges(mustard)).toEqual(['Resting until Tue 22 Dec']);
      expect(badges(mustard, phacelia)).toEqual(['Green manure']);
      // What is left of it covers the bed until spring.
      expect(tasks('2026-12-27', [mustard])).toEqual([]);
      expect(tasks('2026-12-27', [mustard, phacelia])).toEqual([]);
    });
  });

  it('sows a green manure in autumn, and covers the soil when it is too late for that', () => {
    const beans = testPlanting('bed', 'broad-bean', 2026, {
      actual: { sowDirect: '2026-03-01', clear: '2026-08-10' },
    });
    expect(tasks('2026-09-05', [beans])).toMatchObject([
      { title: 'Sow a green manure in Bed 4', from: '2026-09-01', to: '2026-10-31' },
    ]);
    expect(tasks('2026-12-23', [beans])).toMatchObject([
      { title: 'Cover Bed 4 for the winter', from: '2026-11-01', to: '2027-01-31' },
    ]);
    expect(tasks('2027-02-01', [beans])).toEqual([]);
    expect(tasks('2026-07-01', [beans])).toEqual([]);
    // One of summer has rotted away by then, and one of autumn lies on the bed until spring.
    const cutDown = (date: string) => [line('green-manure-dug-in', date)];
    expect(tasks('2026-09-05', [], cutDown('2026-07-10'))).toMatchObject([
      { title: 'Sow a green manure in Bed 4' },
    ]);
    expect(tasks('2026-12-27', [], cutDown('2026-11-10'))).toEqual([]);
  });

  it('leaves beds alone that are planted, covered or manured for the winter', () => {
    const garlic = planned('onion', '2026-10-15', '2027-07-10');
    // A few days late and not logged yet: still on its way.
    expect(tasks('2026-10-20', [garlic])).toEqual([]);
    expect(tasks('2026-12-23', [garlic])).toEqual([]);
    expect(tasks('2026-12-23', [], [line('manure', '2026-11-08')])).toEqual([]);
    expect(tasks('2026-12-23', [], [line('mulch', '2026-11-08', { mulch: 'membrane' })])).toEqual(
      [],
    );
    expect(tasks('2026-12-23', [], [], [{ ...bed, use: 'perennial' }])).toEqual([]);
  });

  it('gives the starter plot a job for each empty bed and none for the planted ones', () => {
    const now = [
      testPlanting('Bed 1', 'parsnip', 2026),
      testPlanting('Bed 8', 'leek', 2026),
      testPlanting('Bed 6', 'purple-sprouting-broccoli', 2026),
      testPlanting('Rhubarb bed', 'rhubarb', 2026),
    ];
    const titles = tasks('2026-12-23', now, [], starterBeds()).map((t) => t.title);
    const empty = [2, 3, 4, 5, 7, 9];
    expect(titles).toEqual(empty.map((n) => `Top up the mulch on Bed ${n}`));
    const dug = starterBeds().map((b) => ({ ...b, noDig: false }));
    const covers = tasks('2026-12-23', now, [], dug).map((t) => t.title);
    expect(covers).toEqual(empty.map((n) => `Cover Bed ${n} for the winter`));
    // In the new year the leeks are still there.
    expect(tasks('2027-01-05', now, [], starterBeds())).toHaveLength(6);
  });

  it('keeps each key the same through its season, and different in the next', () => {
    const potatoes = [planned('potato', '2027-06-05', '2027-09-20')];
    const key = (today: string) => tasks(today, potatoes).find((t) => t.action === 'manure')?.key;
    expect(key('2026-12-23')).toBe('condition:feed:bed:2027');
    expect(key('2027-05-01')).toBe('condition:feed:bed:2027');
    const cover = (today: string) => tasks(today, [])[0]?.key;
    expect(cover('2026-12-23')).toBe(cover('2027-01-05'));
    expect(cover('2026-12-23')).not.toBe(cover('2027-12-23'));
    const all = tasks('2026-12-23', potatoes).map((t) => t.key);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('the yearly top-up of a no-dig bed', () => {
  const jobs = (
    today: string,
    plantings: Planting[] = [],
    amendments: Amendment[] = [],
    over: Partial<Bed> = {},
  ) =>
    conditionTasks(
      { beds: [{ ...bed, ...over }], plantings, amendments, crops: testCrops },
      today,
    ).map(({ title, window, action, key, reasons }) => ({
      ...{ title, ...window, key, why: describeReasons(reasons) },
      action: action && 'amendment' in action ? action.amendment : undefined,
    }));
  const topUps = (...args: Parameters<typeof jobs>) =>
    jobs(...args).filter(({ key }) => key.startsWith('condition:top-up:'));
  const strip = (x: number, w: number) => ({ type: 'rect' as const, x, y: 0, w, h: 120 });
  const beans = (clear: Partial<Planting>, over: Partial<Planting> = {}) =>
    testPlanting('bed', 'broad-bean', 2027, {
      actual: { sowDirect: '2026-11-05' },
      ...clear,
      ...over,
    });
  const until = (day: string) => ({ plan: { clear: { from: day, to: day } } });

  it('comes in winter, and stands in for covering the bed', () => {
    expect(jobs('2026-12-31')).toEqual([
      {
        title: 'Top up the mulch on Bed 4',
        from: '2026-11-01',
        to: '2027-03-31',
        action: 'compost',
        key: 'condition:top-up:bed:2026',
        why: 'A no-dig bed gets 2.5 to 5 cm of compost on top each year. At 2.5 cm, a square metre takes 25 litres. Spread it where the ground is clear.',
      },
    ]);
    expect(topUps('2027-03-31')).toHaveLength(1);
    expect(topUps('2027-04-01')).toEqual([]);
    expect(topUps('2027-11-01')[0]?.key).toBe('condition:top-up:bed:2027');
    // There is still time for a green manure before it.
    expect(jobs('2026-09-10').map((t) => t.title)).toEqual([
      'Sow a green manure in Bed 4',
      'Top up the mulch on Bed 4',
    ]);
  });

  it('is only for beds that are no-dig, and not for crops that stay', () => {
    expect(topUps('2026-12-31', [], [], { noDig: false })).toEqual([]);
    expect(topUps('2026-12-31', [], [], { use: 'perennial' })).toEqual([]);
    expect(topUps('2026-12-31', [], [], { use: 'perennial', noDig: true })).toEqual([]);
    expect(topUps('2026-12-31', [], [], { use: 'fallow' })).toHaveLength(1);
  });

  it('is done once there is compost or manure on the bed', () => {
    const spread = (...of: Parameters<typeof line>) => topUps('2026-12-31', [], [line(...of)]);
    expect(spread('manure', '2026-11-01')).toEqual([]);
    expect(spread('compost', '2026-06-01')).toEqual([]);
    expect(spread('mulch', '2026-11-01', { mulch: 'compost' })).toEqual([]);
    expect(spread('mulch', '2026-11-01', { mulch: 'straw' })).toHaveLength(1);
    expect(spread('compost', '2026-05-31')).toHaveLength(1);
  });

  it('waits for late winter on sandy soil, which is covered until then', () => {
    expect(jobs('2026-12-31', [], [], { soil: 'sand' })).toMatchObject([
      { title: 'Cover Bed 4 for the winter' },
      { title: 'Top up the mulch on Bed 4', from: '2027-02-01', to: '2027-03-31' },
    ]);
  });

  it('waits for what fills the bed, also when that is after the spring', () => {
    const june = { from: '2027-06-30', to: '2027-07-28' };
    expect(topUps('2026-12-31', [beans(until('2027-06-30'))])).toMatchObject([june]);
    // Nobody knows when they will be over, until they are.
    expect(topUps('2026-12-31', [beans({})])).toEqual([]);
    const cleared = beans({ actual: { sowDirect: '2026-11-05', clear: '2027-06-30' } });
    expect(topUps('2027-07-02', [cleared])).toMatchObject([june]);
    // That is the compost for the winter after as well.
    const spread = [line('compost', '2027-07-02')];
    expect(topUps('2027-07-03', [cleared], spread)).toEqual([]);
    expect(topUps('2027-12-01', [cleared], spread)).toEqual([]);
    expect(topUps('2028-12-01', [cleared], spread)).toHaveLength(1);
  });

  it('does not come in summer for what was sown since spring', () => {
    const peas = testPlanting('bed', 'broad-bean', 2027, {
      actual: { sowDirect: '2027-04-05' },
      ...until('2027-07-01'),
    });
    expect(topUps('2027-05-01', [peas])).toEqual([]);
    const over = { ...peas, actual: { sowDirect: '2027-04-05', clear: '2027-07-01' } };
    expect(topUps('2027-07-02', [over])).toEqual([]);
  });

  it('goes round what stands in a part of the bed', () => {
    const winter = { from: '2026-11-01', to: '2027-03-31' };
    expect(topUps('2026-12-31', [beans({}, { region: strip(0, 100) })])).toMatchObject([winter]);
    // Clearing a small part in summer does not bring it back.
    const part = (w: number) =>
      beans({ actual: { sowDirect: '2026-11-05', clear: '2027-05-05' } }, { region: strip(0, w) });
    expect(topUps('2027-05-06', [part(30)])).toEqual([]);
    expect(topUps('2027-05-06', [part(200)])).toMatchObject([{ from: '2027-05-05' }]);
  });

  it('is over before the next crop fills the bed', () => {
    const coming = (region?: Planting['region']) =>
      testPlanting('bed', 'carrot', 2027, {
        plan: { sowDirect: { from: '2027-03-10', to: '2027-03-20' } },
        ...(region && { region }),
      });
    const [job] = topUps('2026-12-31', [coming()]);
    expect(job?.to).toBe('2027-03-09');
    expect(topUps('2026-12-31', [coming(strip(0, 60))])[0]?.to).toBe('2027-03-31');
  });

  it('is one job with the manure for a hungry crop', () => {
    const potatoes = testPlanting('bed', 'potato', 2027, {
      plan: { plantOut: { from: '2027-04-05', to: '2027-04-05' } },
    });
    const all = jobs('2026-12-31', [potatoes]);
    expect(all.map((t) => t.title)).toEqual(['Add manure to Bed 4']);
    expect(all[0]?.why).toMatch(/It is the yearly top-up of a no-dig bed too/);
    expect(jobs('2026-12-31', [potatoes], [], { noDig: false })[0]?.why).not.toMatch(/no-dig/);
  });

  it('waits until a green manure is cut down', () => {
    const rye = line('green-manure-sown', '2026-09-10', { material: 'Rye' });
    expect(topUps('2027-03-05', [], [rye])).toEqual([]);
    const cut = line('green-manure-dug-in', '2027-03-04');
    expect(topUps('2027-03-05', [], [rye, cut])).toHaveLength(1);
  });
});
