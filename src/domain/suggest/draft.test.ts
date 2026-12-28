import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import {
  aStructure,
  aTree,
  at,
  bedsOf,
  crop,
  drafted,
  grew,
  inputFor,
  list,
  placements,
  planned,
  planting,
  plot,
  proposed,
  SEASON,
  starterPlot,
} from '../../test/drafting';
import { testAmendment, testBed, testProblemLog } from '../../test/growing';
import { restDaysOf } from '../condition';
import { daysBetween } from '../dates';
import { overlapFraction } from '../geometry';
import { siteOf } from '../grow-list/beds';
import { isCounted, usualPlants } from '../grow-list/numbers';
import { usualRepeat } from '../grow-list/stand';
import { regionForCount, spacingOf, usualLayout } from '../spacing';
import type { Bed, GrowItem, Planting, Shape } from '../types';
import { type DraftInput, drafting, type Placement } from '.';
import { maskFor } from './parts';
import { sizeIn } from './sizes';

const lots = { amount: 'lots' as const };
const oneBed = [testBed('Bed 1')];
const REST = restDaysOf({ kind: 'green-manure-dug-in' });

/** The first crop of a draft of some crops. */
const first = (items: DraftInput['items'], records = plot(), over: Partial<DraftInput> = {}) =>
  placements(drafted(inputFor(items, records, over)))[0];
const consOf = (placement: Placement | undefined) =>
  placement?.cons.map(({ level, title }) => `${level}: ${title}`);

describe('a draft of twelve common crops on the starter plot', () => {
  const items = list(
    'potato-maincrop',
    'winter-squash',
    'carrot',
    'calabrese',
    'onion',
    'leek',
    'pea',
    'climbing-french-bean',
    'beetroot',
    'courgette',
    ['lettuce-loose-leaf', { amount: 'little', succession: true }],
    ['spinach', { amount: 'little' }],
  );
  const input = inputFor(items, starterPlot());
  const draft = drafted(input);
  const all = placements(draft);
  const beds = bedsOf(draft);

  it('finds a place for each', () => {
    expect(draft.unplaced).toEqual([]);
    expect(all).toHaveLength(items.length);
  });

  it('gives the manured beds to hungry crops, and not to carrots', () => {
    const hungry = ['potato-maincrop', 'winter-squash', 'courgette', 'calabrese', 'leek'];
    for (const bed of ['Bed 4', 'Bed 5']) {
      const fed = all.filter((one) => one.bed.name === bed);
      expect(fed.length, bed).toBeGreaterThan(0);
      for (const { crop, pros } of fed) {
        expect(hungry).toContain(crop.id);
        expect(pros[0], crop.id).toMatchObject({ kind: 'amendment', amendment: 'manure' });
      }
    }
  });

  it('puts no brassica after the broccoli, and never uses a bed that is kept for something', () => {
    expect(beds.calabrese).not.toBe('Bed 6');
    expect(draft.beds.map(({ bed }) => bed.name)).toEqual(
      Array.from({ length: 9 }, (_, i) => `Bed ${i + 1}`),
    );
  });

  it('never has two crops in one place', () => {
    for (const { bed, placements, standing } of draft.beds) {
      const stays = [
        ...placements.map((p) => ({ ...p, id: p.item.id, mask: maskFor(p.place) })),
        ...standing.map((s) => ({ ...s, id: s.plantingId })),
      ];
      for (const [i, a] of stays.entries()) {
        for (const b of stays.slice(i + 1)) {
          const isClash = a.mask & b.mask && a.from < b.until && b.from < a.until;
          expect(Boolean(isClash), `${a.id} and ${b.id} in ${bed.name}`).toBe(false);
        }
      }
    }
  });

  it('says something about the rotation or the soil of each', () => {
    const known = ['rotation', 'rotation-clear', 'no-history', 'amendment'];
    for (const { item, pros, cons, notes } of all) {
      const said = [...pros, ...cons.flatMap(({ reasons }) => reasons), ...notes].map(
        (r) => r.kind,
      );
      expect(said.filter((kind) => known.includes(kind)).length, item.id).toBeGreaterThan(0);
    }
  });

  it('comes out the same each time', () => {
    expect(proposed(input)).toEqual(proposed(input));
  });

  it('has other beds for "Try another", but not for what is locked', () => {
    const now = proposed(input).map((item) =>
      item.id === 'onion' && item.place ? { ...item, place: { ...item.place, kept: true } } : item,
    );
    const another = drafted({ ...input, items: now }, { isAnother: true });
    const others = bedsOf(another);
    expect(others.onion).toBe(beds.onion);
    expect(another.unplaced).toEqual([]);
    const moved = items.filter(({ id }) => others[id] !== beds[id]);
    expect(moved.length).toBeGreaterThanOrEqual(2);
  });

  it('gives a place to a new crop, and leaves the others where they are', () => {
    const now = [...proposed(input), ...list('sweetcorn')];
    const more = bedsOf(drafted({ ...input, items: now }, { only: new Set(['sweetcorn']) }));
    expect(more).toEqual({ ...beds, sweetcorn: expect.any(String) });
  });
});

it('never squeezes a crop into a strip that is narrower than it needs', () => {
  const bed = testBed('Bed 1');
  const ground = { type: 'rect' as const, x: 0, y: 0, w: 300, h: 120 };
  const narrow: string[] = [];
  for (const one of builtInCrops.filter((c) => isCounted(c) && usualLayout(c) === 'rows')) {
    for (const household of [1, 2, 4]) {
      const item = { id: one.id, cropId: one.id } as GrowItem;
      const wanted = { item, crop: one, variety: undefined };
      const site = { bed, ground, areaM2: 3.6 };
      const size = sizeIn(wanted, site, { bedM2: 3.6, household });
      if (size === null || size === 12) continue;
      const plants = usualPlants(one, {}, household) as number;
      const count = Math.ceil(plants * 0.9);
      const form = regionForCount(ground, spacingOf(one), 'rows', count)?.region.w ?? 300;
      if (size * 25 < form - 1)
        narrow.push(`${one.id} for ${household}: ${size * 25}, not ${form}`);
    }
  }
  expect(narrow).toEqual([]);
  const [marrow] = placements(drafted(inputFor(list('marrow'), plot({ beds: oneBed }))));
  expect(marrow?.place).toMatchObject({ from: 0, to: 4 });
});

it('sets out two pumpkins at their usual distance', () => {
  const { sowings } = first(list(['pumpkin', { plants: 2 }])) as Placement;
  expect(sowings[0]?.fit).toMatchObject({ count: 2, inRowCm: 150 });
  expect(sowings[0]?.fit.trails).toBeUndefined();
});

it('says how many there should be when the household has grown since', () => {
  const [leeks] = proposed(inputFor(list('leek'), plot())) as [GrowItem];
  const now = plot();
  const input = inputFor([leeks], { ...now, plot: { ...now.plot, household: 4 } });
  const [there] = placements(drafting(input).draft);
  expect(there?.asked).toBe(80);
  expect(there?.sowings[0]?.fit.count).toBeLessThan(60);
});

it('gives three pumpkins a bed of their own, with the shoots over the paths', () => {
  for (const id of ['pumpkin', 'winter-squash']) {
    const { place, sowings } = first(list(id)) as Placement;
    expect(place, id).toMatchObject({ from: 0, to: 12 });
    expect(sowings[0]?.fit, id).toMatchObject({ count: 3, trails: true, tight: false });
  }
});

describe('a list that is too long for the plot', () => {
  // Each takes a whole bed all summer, and there are two.
  const three = list(['potato-maincrop', lots], ['winter-squash', lots], ['sweetcorn', lots]);

  it('says what it has no room for', () => {
    const { unplaced, beds, asked, room } = drafted(inputFor(three, plot()));
    expect(beds.flatMap((bed) => bed.placements)).toHaveLength(2);
    expect(unplaced).toMatchObject([{ why: 'room', reasons: [{ kind: 'no-room' }], fits: null }]);
    expect(room).toBeCloseTo(2);
    expect(asked).toBeGreaterThan(1.5);
    expect(asked).toBeLessThan(3);
  });

  it('gives a must-have its place first, whatever it takes from others', () => {
    for (const { id } of three) {
      const items = three.map((item) => (item.id === id ? { ...item, mustHave: true } : item));
      const { unplaced } = drafted(inputFor(items, plot()));
      expect(unplaced.map(({ item }) => item.id)).not.toContain(id);
    }
  });

  it('offers less of a crop where that would fit', () => {
    // The squash has half a bed, which leaves one and a half for two that want a whole one.
    const items = list(
      ['winter-squash', { plants: 1, mustHave: true }],
      ['potato-maincrop', { plants: 12 }],
      ['sweetcorn', { plants: 20 }],
    );
    const { unplaced } = drafted(inputFor(items, plot()));
    expect(unplaced).toMatchObject([{ why: 'room', fits: { amount: 'little' } }]);
    expect(unplaced[0]?.fits?.plants).toBeGreaterThanOrEqual(5);
  });
});

it('says how many there is room for, however many were asked for', () => {
  const kept = planned('onion', 'Bed 1', `${SEASON}-03-10`, {
    region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
  });
  const records = plot({ beds: oneBed, plantings: [kept] });
  const { unplaced } = drafted(inputFor(list(['leek', { plants: 120 }]), records));
  expect(unplaced).toMatchObject([{ why: 'room', fits: { bed: { name: 'Bed 1' } } }]);
  expect(unplaced[0]?.fits?.plants).toBeGreaterThanOrEqual(35);
  expect(unplaced[0]?.fits?.plants).toBeLessThanOrEqual(50);
});

describe.each([150, 200, 225])('beside a crop that is %s cm wide', (w) => {
  it('takes as many as it said that there is room for, also when they are sown again', () => {
    const refused: string[] = [];
    let offers = 0;
    const kept = planned('onion', 'Bed 1', `${SEASON}-03-10`, {
      region: { type: 'rect', x: 0, y: 0, w, h: 120 },
      plan: { sowDirect: { from: `${SEASON}-03-01`, to: `${SEASON}-03-07` } },
    });
    const now = plot({ beds: oneBed, plantings: [kept] });
    const records = { ...now, plot: { ...now.plot, household: 4 } };
    for (const { id } of builtInCrops.filter(isCounted)) {
      for (const succession of [undefined, true]) {
        const place = (plants?: number) =>
          drafted(inputFor(list([id, { succession, plants }]), records));
        const plants = place().unplaced[0]?.fits?.plants;
        if (!plants) continue;
        offers++;
        if (place(plants).unplaced.length > 0) refused.push(`${plants} ${id}`);
      }
    }
    expect(refused).toEqual([]);
    expect(offers).toBeGreaterThan(20);
  });
});

describe('why a crop has no place', () => {
  const why = (items: DraftInput['items'], records = plot(), over: Partial<DraftInput> = {}) =>
    drafted(inputFor(items, records, over)).unplaced.map((one) => one.why);

  it('is that nobody has looked for one since it came onto the list', () => {
    const placed = proposed(inputFor(list('carrot'), plot()));
    const items = [...placed, ...list(['beetroot', { amount: 'little' }])];
    const { unplaced } = drafting(inputFor(items, plot())).draft;
    expect(unplaced).toMatchObject([
      { item: { id: 'beetroot' }, why: 'untried', reasons: [], fits: { amount: 'little' } },
    ]);
  });

  it('is that it is too late this season', () => {
    const today = '2027-08-20';
    expect(why(list('parsnip', 'onion'), plot(), { today })).toEqual(['late', 'late']);
  });

  it('is that it needs a greenhouse or a tunnel', () => {
    const items = list('tomato-greenhouse');
    expect(why(items)).toEqual(['cover']);
    const beds = [testBed('Bed 1'), testBed('Tunnel', { cover: 'polytunnel' })];
    expect(first(items, plot({ beds }))?.bed.name).toBe('Tunnel');
    // The place that it had is none any more once the cover is gone.
    const placed = list(['tomato-greenhouse', at('Bed 1', 0, 6)]);
    const { draft } = drafting(inputFor(placed, plot()));
    expect(draft.unplaced).toMatchObject([{ why: 'cover' }]);
  });

  it('is that not even one would fit', () => {
    const beds = [testBed('Tub', { shape: { type: 'rect', x: 0, y: 0, w: 50, h: 40 } })];
    const { unplaced } = drafted(inputFor(list('pumpkin', 'radish'), plot({ beds })));
    expect(unplaced).toMatchObject([{ item: { id: 'pumpkin' }, why: 'small' }]);
  });

  it('is what speaks against every bed, each thing once', () => {
    const problemLogs = ['Bed 1', 'Bed 2'].map((bedId) =>
      testProblemLog('2026-07-01', 'clubroot', { bedId }),
    );
    const { unplaced } = drafted(inputFor(list('cauliflower'), plot({ problemLogs })));
    expect(unplaced).toMatchObject([{ why: 'avoid', fits: null }]);
    expect(unplaced[0]?.reasons).toEqual([
      { kind: 'soil-disease', problemId: 'clubroot', untilYear: expect.any(Number) },
    ]);
  });

  it('is not that every bed had its family last year', () => {
    const plantings = [grew('kale', 'Bed 1'), grew('calabrese', 'Bed 2')];
    const there = first(list('cauliflower'), plot({ plantings }));
    expect(consOf(there)).toEqual(['caution: Its family was here lately']);
    // It takes the one bed that had something else.
    const [kale] = plantings;
    const records = plot({ plantings: kale ? [kale, grew('pea', 'Bed 2')] : [] });
    expect(first(list('cauliflower'), records)?.bed.name).toBe('Bed 2');
  });

  it('is that there are no beds yet', () => {
    const { unplaced, beds, room } = drafted(inputFor(list('carrot'), plot({ beds: [] })));
    expect(unplaced).toMatchObject([{ why: 'room', reasons: [] }]);
    expect([beds, room]).toEqual([[], 0]);
  });
});

describe('the groundwork of the last draft', () => {
  const input = inputFor(list('carrot', 'leek', 'onion'), plot());
  const isBare = drafting(input);
  const answersTo = (asked: typeof input, last?: typeof isBare.groundwork) => {
    const { draft, propose } = drafting(asked, last);
    return { draft, places: propose() };
  };

  it('serves again when crops have a place or are a must', () => {
    const items = proposed(input).map((item) => ({ ...item, mustHave: item.id === 'leek' }));
    const next = { ...input, items };
    expect(drafting(next, isBare.groundwork).groundwork).toBe(isBare.groundwork);
    expect(answersTo(next, isBare.groundwork)).toEqual(answersTo(next));
  });

  it('is made anew for anything else', () => {
    const lots = input.items.map((item) => ({ ...item, amount: 'lots' as const }));
    const others = [
      { ...input, items: lots },
      { ...input, items: input.items.slice(1) },
      { ...input, today: '2027-05-20' },
      { ...input, records: plot({ plantings: [grew('leek', 'Bed 1')] }) },
    ];
    for (const other of others) {
      expect(drafting(other, isBare.groundwork).groundwork).not.toBe(isBare.groundwork);
      expect(answersTo(other, isBare.groundwork)).toEqual(answersTo(other));
    }
  });
});

describe('what the draft leaves to its owner', () => {
  it('is the bed of a crop that stays for years, what was left out, and other seasons', () => {
    const items = list(
      'carrot',
      'rhubarb',
      ['leek', { leftOut: SEASON }],
      ['onion', { seasonYear: SEASON + 1 }],
      'apple',
    );
    const draft = drafted(inputFor(items, plot()));
    expect(Object.keys(bedsOf(draft))).toEqual(['carrot']);
    expect(draft.staying.map(({ item }) => item.id)).toEqual(['rhubarb']);
    expect(draft.leftOut.map(({ item }) => item.id)).toEqual(['leek']);
    expect(draft.unplaced).toEqual([]);
  });

  it('is what has a planting by now', () => {
    const own = planned('carrot', 'Bed 1', '2027-04-10', { growItemId: 'carrot' });
    const items = list('carrot', 'leek');
    const after = drafted(inputFor(items, plot({ plantings: [own] })));
    expect(Object.keys(bedsOf(after))).toEqual(['leek']);
    expect(after.beds[0]?.standing.map(({ crop }) => crop.id)).toEqual(['carrot']);
    // Without the planting, it is drafted again.
    expect(Object.keys(bedsOf(drafted(inputFor(items, plot()))))).toHaveLength(2);
  });

  it('is a crop that has a bed for the season already, unless it asks for something else', () => {
    const autumn = planned('broad-bean', 'Bed 1', '2026-11-05', {
      methodId: 'autumn-direct-sow',
      varietyId: 'aquadulce-claudia',
      seasonYear: SEASON,
      actual: { sowDirect: '2026-11-05' },
    });
    const draftOf = (over: Partial<GrowItem>, plantings = [autumn]) => {
      const { draft, propose } = drafting(
        inputFor(list(['broad-bean', over]), plot({ plantings })),
      );
      return { there: draft.already.map(({ bed }) => bed.name), places: propose().size };
    };
    const isThere = { there: ['Bed 1'], places: 0 };
    const isWanted = { there: [], places: 1 };
    expect(draftOf({})).toEqual(isThere);
    // It has a place from before the others were sown.
    expect(draftOf(at('Bed 2', 0, 6))).toEqual(isThere);
    expect(draftOf({ varietyId: 'aquadulce-claudia' })).toEqual(isThere);
    expect(draftOf({ methodId: 'autumn-direct-sow' })).toEqual(isThere);
    expect(draftOf({ varietyId: 'karmazyn' })).toEqual(isWanted);
    expect(draftOf({ methodId: 'direct-sow' })).toEqual(isWanted);
    expect(draftOf({ start: { from: '2027-04-01', to: '2027-04-14' } })).toEqual(isWanted);
    expect(draftOf({ succession: true })).toEqual(isWanted);
    expect(draftOf({ mustHave: true })).toEqual(isWanted);
    // Nor are those that nobody sowed, that have lost their bed, or that were asked for as well.
    const missed = { sowDirect: { from: '2026-10-29', to: '2026-11-11' } };
    expect(draftOf({}, [{ ...autumn, plan: missed, actual: {} }])).toEqual(isWanted);
    expect(draftOf({}, [{ ...autumn, id: 'homeless', bedId: null }])).toEqual(isWanted);
    expect(draftOf({}, [{ ...autumn, id: 'homeless', bedId: null }, autumn])).toEqual(isThere);
    const two = list('broad-bean', ['broad-bean', { id: 'others' }]);
    const plantings = [{ ...autumn, growItemId: 'others' }];
    expect(drafting(inputFor(two, plot({ plantings }))).draft.already).toEqual([]);
    // Those of last year are no reason to go without.
    expect(draftOf({}, [grew('broad-bean', 'Bed 1')])).toEqual(isWanted);
  });

  it('is a crop in a bed where it had better not be', () => {
    const records = plot({ beds: oneBed, plantings: [grew('kale', 'Bed 1')] });
    const where = at('Bed 1', 0, 6, { kept: true });
    const items = list(['calabrese', where]);
    const [there] = placements(drafting(inputFor(items, records)).draft);
    expect(there).toMatchObject({ bed: { name: 'Bed 1' }, ...where });
    expect(consOf(there)).toEqual(['caution: Its family was here lately']);
    expect(bedsOf(drafted(inputFor(items, records)))).toEqual({ calabrese: 'Bed 1' });
  });

  it('is a place that something else has got since', () => {
    const plantings = [planned('potato-maincrop', 'Bed 1', '2027-04-10')];
    const items = list(['winter-squash', at('Bed 1', 0, 12)]);
    const input = inputFor(items, plot({ plantings }));
    const [there] = placements(drafting(input).draft);
    expect(there?.cons).toContainEqual({
      level: 'caution',
      title: 'No room yet',
      reasons: [{ kind: 'taken', cropId: 'potato-maincrop', until: expect.any(String) }],
    });
    expect(bedsOf(drafted(input))).toEqual({ 'winter-squash': 'Bed 2' });
  });

  it('is nothing that belongs to the draft of another season', () => {
    const last = { seasonYear: SEASON - 1 };
    const items = list(['leek', { leftOut: SEASON - 1 }], ['carrot', at('Bed 1', 0, 3, last)]);
    const { draft, propose } = drafting(inputFor(items, plot()));
    expect(draft.leftOut).toEqual([]);
    expect(draft.unplaced.map(({ item, why }) => [item.id, why])).toEqual([
      ['leek', 'untried'],
      ['carrot', 'untried'],
    ]);
    expect([...propose().values()].map((place) => place?.seasonYear)).toEqual([SEASON, SEASON]);
  });

  it('is nothing in a bed that has gone, or is kept for something else by now', () => {
    const items = list(['carrot', at('Bed 1', 0, 3)]);
    for (const beds of [[testBed('Bed 2')], [testBed('Bed 1', { use: 'fallow' })]]) {
      const { draft } = drafting(inputFor(items, plot({ beds })));
      expect(placements(draft)).toEqual([]);
      expect(draft.unplaced).toHaveLength(1);
    }
  });
});

describe('the bed that a crop gets', () => {
  const bedFor = (cropId: string, records: DraftInput['records']) =>
    first(list(cropId), records)?.bed.name;

  it('is one where its family has not been for long enough', () => {
    expect(bedFor('carrot', plot({ plantings: [grew('parsnip', 'Bed 1')] }))).toBe('Bed 2');
    expect(bedFor('carrot', plot({ plantings: [grew('parsnip', 'Bed 2')] }))).toBe('Bed 1');
  });

  it('says how long ago its family was there, also when it needs no gap', () => {
    const courgette = (...plantings: Planting[]) =>
      first(
        list('courgette'),
        plot({
          beds: oneBed,
          plantings,
          amendments: [testAmendment('Bed 1', 'compost', '2027-03-01')],
        }),
      );
    const kale = grew('kale', 'Bed 1', 2024);
    const clear = { kind: 'rotation-clear', group: 'cucurbit', since: 2024 };
    expect(courgette(kale)?.pros).toContainEqual(clear);
    const squashIn = (year: number) => courgette(kale, grew('winter-squash', 'Bed 1', year));
    const since = { kind: 'rotation', group: 'cucurbit', minGapYears: 1 };
    expect(squashIn(2025)?.pros).toContainEqual({ ...since, lastYear: 2025 });
    expect(squashIn(2025)?.pros).not.toContainEqual(clear);
    expect(squashIn(2026)?.pros.map(({ kind }) => kind)).toEqual(['amendment', 'sun']);
    expect(squashIn(2026)?.notes).toEqual([
      { kind: 'text', text: expect.stringMatching(/^The squash family grew here in 2026 too\./) },
    ]);
  });

  it('says when a hungry crop has nothing to live on, and praises no hungry crop before it', () => {
    const kale = planting('cavolo-nero', 'Bed 1', {
      methodId: 'indoor-sow',
      actual: { plantOut: '2026-06-25', clear: '2027-02-15' },
    });
    const courgetteIn = (records: Partial<DraftInput['records']>) =>
      first(list('courgette'), plot({ beds: oneBed, ...records }));
    const praise = expect.objectContaining({ kind: 'follows' });
    const feed = {
      kind: 'text',
      text: expect.stringMatching(
        /^First add a bucketful of manure or compost for each plant\. A hungry crop, and there is no/,
      ),
    };
    const unfed = courgetteIn({ plantings: [kale] });
    expect(unfed?.notes).toContainEqual(feed);
    expect(unfed?.pros).not.toContainEqual(praise);
    const amendments = [testAmendment('Bed 1', 'compost', '2027-03-01')];
    const fed = courgetteIn({ plantings: [kale], amendments });
    expect(fed?.notes).not.toContainEqual(feed);
    expect(fed?.pros).toContainEqual(praise);
    // Peas leave something behind.
    const peas = { ...kale, cropId: 'pea', methodId: 'direct-sow' as const };
    expect(courgetteIn({ plantings: [peas] })?.pros).toContainEqual(praise);
  });

  it('is not a manured one for roots, which are sown in spring then', () => {
    const amendments = [testAmendment('Bed 1', 'manure', '2026-11-01')];
    const parsnips = first(list('parsnip'), plot({ amendments }));
    expect(parsnips?.bed.name).toBe('Bed 2');
    expect(parsnips?.from.slice(0, 7)).toBe('2027-03');
    // With no other bed they are still sown in time, with a warning.
    const manured = plot({ beds: oneBed, amendments });
    expect(consOf(first(list('parsnip'), manured))).toEqual(['caution: Manured recently']);
    // Radishes are out before they go deep.
    const radishes = first(list('radish'), manured, { today: '2027-05-20' });
    expect(radishes?.notes.filter(({ kind }) => kind === 'text')).toEqual([]);
    // Carrots lose little by waiting, and say what for.
    const carrots = first(list('carrot'), manured);
    expect(carrots?.from.slice(0, 7)).toBe('2027-05');
    expect(carrots?.notes).toEqual(
      expect.arrayContaining([
        { kind: 'text', text: expect.stringMatching(/^Roots can fork within a year of manure/) },
        {
          kind: 'text',
          text: 'It goes in later than is best, to leave time for the manure to rot down',
        },
      ]),
    );
  });

  it('is another one than last year’s, for squash as well, also when that one has manure', () => {
    const records = plot({
      plantings: [grew('winter-squash', 'Bed 1'), grew('kale', 'Bed 2')],
      amendments: [testAmendment('Bed 1', 'manure', '2026-11-08')],
    });
    expect(bedFor('courgette', records)).toBe('Bed 2');
  });

  it('is used without a record of what grew there, which it says', () => {
    const { beds } = drafted(inputFor(list('carrot'), plot({ beds: oneBed })));
    expect(beds[0]).toMatchObject({ isUnrecorded: true });
    expect(beds[0]?.placements).toMatchObject([{ cons: [], notes: [{ kind: 'no-history' }] }]);
  });

  it('has no disease of it in the soil', () => {
    const problemLogs = [testProblemLog('2025-07-01', 'clubroot', { bedId: 'Bed 1' })];
    expect(bedFor('calabrese', plot({ problemLogs }))).toBe('Bed 2');
  });

  it('is in the sun, for a crop that wants it', () => {
    // On three sides of Bed 1.
    const walls = (heightCm: number) => [
      aStructure('shed', { x: -40, y: 130, w: 380, h: 20 }, heightCm),
      aStructure('shed', { x: -40, y: -40, w: 20, h: 170 }, heightCm),
      aStructure('shed', { x: 320, y: -40, w: 20, h: 170 }, heightCm),
    ];
    expect(bedFor('tomato', plot({ structures: walls(150) }))).toBe('Bed 2');
    // Lettuce does not mind some shade, and leaves the sun to others. Too much is too much.
    expect(bedFor('lettuce-loose-leaf', plot({ structures: walls(150) }))).toBe('Bed 1');
    expect(bedFor('lettuce-loose-leaf', plot({ structures: walls(400) }))).toBe('Bed 2');
    for (const [cropId, heightCm, con] of [
      ['tomato', 150, 'Part shade'],
      ['tomato', 400, 'Little sun'],
      ['lettuce-loose-leaf', 400, 'Little sun'],
    ] as const) {
      const only = first(list(cropId), plot({ beds: oneBed, structures: walls(heightCm) }));
      expect(consOf(only)).toContain(`caution: ${con}`);
    }
  });

  it('is not the one that trees drink from, for a thirsty crop', () => {
    const trees = [aTree(50, 200), aTree(250, 200)];
    expect(bedFor('courgette', plot({ trees }))).toBe('Bed 2');
    const only = first(list('courgette'), plot({ beds: oneBed, trees }));
    const [roots] = only?.cons ?? [];
    expect(roots).toMatchObject({ level: 'caution', title: 'Thirsty roots' });
    // Together they take what the bed is said to lose.
    const { thirstPct } = siteOf(oneBed[0] as Bed, plot({ beds: oneBed, trees }));
    const shares = roots?.reasons.map((r) => (r.kind === 'tree' ? r.sharePct : 0)) ?? [];
    expect(shares).toHaveLength(2);
    expect(shares.reduce((sum, pct) => sum + pct)).toBeCloseTo(thirstPct);
  });

  it('is near to water, for a thirsty crop', () => {
    for (const [x, name] of [
      [-60, 'Bed 1'],
      [760, 'Bed 2'],
    ] as const) {
      const butt = aStructure('waterbutt', { x, y: 0, w: 60, h: 60 });
      const placement = first(list('courgette'), plot({ structures: [butt] }));
      expect(placement?.bed.name).toBe(name);
      expect(placement?.pros).toContainEqual({ kind: 'near-water', structureId: butt.id });
    }
  });

  it('is where a tall crop shades no other', () => {
    const beds = [
      testBed('Lower', { shape: { type: 'rect', x: 0, y: 200, w: 300, h: 120 } }),
      testBed('Upper', { shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 } }),
    ];
    const upper = first(list('sweetcorn'), plot({ beds }));
    expect(upper?.bed.name).toBe('Upper');
    expect(upper?.pros).toContainEqual({ kind: 'tall-crop', effect: 'clear' });
    expect(bedFor('sweetcorn', plot({ beds, plot: { northBearingDeg: 180 } }))).toBe('Lower');
  });

  it('is the one that its family has already, but not that of potatoes for tomatoes', () => {
    const some = { plants: 25 };
    const four = list('carrot', ['leek', some], 'parsnip', ['onion', some]);
    const roots = bedsOf(drafted(inputFor(four, plot())));
    expect(roots.carrot).toBe(roots.parsnip);
    expect(roots.onion).toBe(roots.leek);
    expect(roots.onion).not.toBe(roots.carrot);
    const both = list('potato-maincrop', 'tomato');
    const nightshades = bedsOf(drafted(inputFor(both, plot())));
    expect(nightshades.tomato).not.toBe(nightshades['potato-maincrop']);
    // Potatoes are where blight comes from.
    const little = list(
      ['potato-maincrop', { amount: 'little' }],
      ['tomato', { amount: 'little' }],
    );
    const together = placements(drafted(inputFor(little, plot({ beds: oneBed }))));
    const spreads = { kind: 'spreads', problemId: 'late-blight', cropId: 'potato-maincrop' };
    expect(together.at(-1)?.notes).toContainEqual(spreads);
  });
});

describe('the time that a crop gets', () => {
  const broccoli = planting('purple-sprouting-broccoli', 'Bed 1', {
    methodId: 'indoor-sow',
    actual: { sowIndoors: '2026-04-20', plantOut: '2026-06-25' },
  });

  it('is its best one, unless its bed is taken until later', () => {
    const early = first(list(['beetroot', lots]), plot({ beds: oneBed }));
    expect(early).toMatchObject({ after: null, outBy: null });
    const records = plot({ beds: oneBed, plantings: [broccoli] });
    const { beds } = drafted(inputFor(list(['beetroot', lots]), records));
    const [late] = beds[0]?.placements ?? [];
    expect(late?.after?.id).toBe('purple-sprouting-broccoli');
    expect(late?.from.localeCompare(beds[0]?.standing[0]?.until ?? '')).toBeGreaterThanOrEqual(0);
    expect(late?.from.localeCompare(early?.from ?? '')).toBe(1);
  });

  it('can be that after early potatoes, which are lifted sooner for it', () => {
    const items = list(['potato-second-early', lots], ['leek', lots]);
    const both = placements(drafted(inputFor(items, plot({ beds: oneBed }))));
    expect(both.map(({ item }) => item.id)).toEqual(['potato-second-early', 'leek']);
    const [potatoes, leeks] = both;
    expect(potatoes?.outBy).toBe(leeks?.from);
    expect(potatoes?.until).toBe(leeks?.from);
    expect(leeks?.after?.id).toBe('potato-second-early');
    // Those in a plan that was made by hand are left in peace.
    const plantings = [planned('potato-second-early', 'Bed 1', '2027-04-01')];
    const records = plot({ beds: oneBed, plantings });
    expect(drafted(inputFor(list(['leek', lots]), records)).unplaced).toHaveLength(1);
  });

  it('is after its own family in the same summer only where there is no other bed', () => {
    const items = list(['shallot', lots], ['leek', lots]);
    const leeksIn = (records: DraftInput['records']) =>
      placements(drafted(inputFor(items, records))).find(({ item }) => item.id === 'leek');
    expect(consOf(leeksIn(plot({ beds: oneBed })))).toEqual([
      'caution: Its family was here lately',
    ]);
    expect(leeksIn(plot())?.after).toBeNull();
    // Lettuce can follow them.
    const others = list(['shallot', lots], ['lettuce-loose-leaf', lots]);
    expect(drafted(inputFor(others, plot({ beds: oneBed }))).unplaced).toEqual([]);
  });

  it('waits until manure is no longer fresh, for roots that fork in it', () => {
    const amendments = [testAmendment('Bed 1', 'manure', '2026-11-08')];
    const bare = first(list('carrot'), plot({ beds: oneBed }));
    const fed = first(list('carrot'), plot({ beds: oneBed, amendments }));
    expect(bare?.from.localeCompare('2027-04-15')).toBe(-1);
    expect(daysBetween('2026-11-08', fed?.from ?? '')).toBeGreaterThan(150);
    expect(consOf(fed)).toEqual([]);
  });

  it('is the one that its owner asked for, and no other', () => {
    const start = { from: '2027-05-10', to: '2027-05-16' };
    const items = list(['beetroot', { start }]);
    expect(first(items)?.sowings[0]?.plan.sowDirect).toMatchObject({ from: '2027-05-10' });
    // The bed is taken for all of that week, and it does not wait.
    const taken = plot({
      beds: oneBed,
      plantings: [planned('potato-maincrop', 'Bed 1', '2027-04-10')],
    });
    expect(drafted(inputFor(items, taken)).unplaced).toMatchObject([{ why: 'room' }]);
  });

  it('is from today on, in the middle of a season', () => {
    const today = '2027-07-10';
    const spinach = first(list(['spinach', { succession: true }]), plot(), { today });
    expect(spinach?.from.localeCompare(today)).toBeGreaterThanOrEqual(0);
    expect(spinach?.sowings.length).toBeGreaterThan(0);
  });
});

describe('a crop that is to keep coming', () => {
  const lettuce = first(list(['lettuce-loose-leaf', { succession: true }]));
  const sowings = lettuce?.sowings ?? [];

  it('is sown again and again, side by side in its part of one bed', () => {
    const { times, everyDays } = usualRepeat(crop('lettuce-loose-leaf'));
    expect(sowings).toHaveLength(times);
    const starts = sowings.map(({ plan }) => plan.sowDirect?.from ?? plan.sowIndoors?.from ?? '');
    for (const [i, start] of starts.slice(1).entries()) {
      expect(daysBetween(starts[i] as string, start)).toBeGreaterThanOrEqual(everyDays - 1);
    }
    for (const [i, a] of sowings.entries()) {
      expect(a.fit.count).toBeGreaterThan(0);
      for (const b of sowings.slice(i + 1)) {
        expect(overlapFraction(a.region as Shape, b.region as Shape)).toBe(0);
      }
    }
  });

  it('has its ground from the first sowing until the last is over', () => {
    expect(lettuce?.harvest?.from.localeCompare(lettuce.from)).toBe(1);
    expect(lettuce?.harvest?.to.localeCompare(sowings[0]?.plan.lastHarvest?.to ?? '')).toBe(1);
  });
});

describe('ground that another crop has, or has only just left', () => {
  /** Every pair of crops of a draft that are in the same parts of a bed at the same time. */
  const clashes = (input: DraftInput) =>
    drafted(input).beds.flatMap(({ placements: all, standing }) => {
      const stays = [
        ...all.map((p) => ({ ...p, id: p.item.id, mask: maskFor(p.place) })),
        ...standing.map((s) => ({ ...s, id: s.plantingId, among: null })),
      ];
      return stays.flatMap((a, i) =>
        stays
          .slice(i + 1)
          .filter((b) => a.mask & b.mask && a.from < b.until && b.from < a.until)
          .filter((b) => a.among?.itemId !== b.id && b.among?.itemId !== a.id)
          .map((b) => `${a.id} and ${b.id}`),
      );
    });

  it('is never given out twice, however full the plot is', () => {
    // Taking a few of these out for another try lets one that is left go back to its best time.
    const again = { succession: true };
    const little = { amount: 'little' as const };
    const items = list(
      'potato-first-early',
      ['courgette', lots],
      ['chard', lots],
      'pumpkin',
      ['lettuce-loose-leaf', lots],
      'parsnip',
      'winter-squash',
      ['carrot', little],
      ['dill', again],
      ['beetroot', lots],
      ['swede', lots],
      ['outdoor-cucumber', lots],
      ['florence-fennel', lots],
      ['dwarf-french-bean', again],
      'cavolo-nero',
      ['lambs-lettuce', lots],
      ['pea', { ...little, ...again }],
      ['pak-choi', lots],
      ['broad-bean', { ...little, ...again }],
      'potato-maincrop',
      ['coriander', little],
      ['purple-sprouting-broccoli', little],
    );
    expect(clashes(inputFor(items, starterPlot()))).toEqual([]);
  });

  it('counts in a corner of a bed that is no rectangle', () => {
    const corners = [
      [0, 0],
      [300, 0],
      [300, 120],
      [100, 120],
      [100, 260],
      [0, 260],
    ] as [number, number][];
    const records = plot({
      beds: [testBed('Bed 1', { shape: { type: 'polygon', points: corners } })],
      plantings: [
        planned('potato-maincrop', 'Bed 1', `${SEASON}-04-10`, {
          region: { type: 'rect', x: 0, y: 150, w: 100, h: 110 },
        }),
      ],
    });
    // All of the bed would be on top of the potatoes. Beside them there is room.
    const squash = drafted(inputFor(list(['winter-squash', lots]), records));
    expect(placements(squash)).toEqual([]);
    expect(squash.unplaced[0]?.fits).toMatchObject({ amount: 'little', plants: 1 });
    expect(
      first(list(['winter-squash', { plants: 1 }]), records)?.sowings[0]?.region,
    ).toBeDefined();
  });

  it('rests after a green manure before the next crop goes in', () => {
    const records = plot({ beds: oneBed });
    const both = placements(drafted(inputFor(list(['phacelia', lots], ['kale', lots]), records)));
    const [phacelia, kale] = both;
    expect(both.map(({ crop: { id } }) => id)).toEqual(['phacelia', 'kale']);
    expect(daysBetween(phacelia?.until ?? '', kale?.from ?? '')).toBeGreaterThanOrEqual(REST);
    const sown = { plantings: [planned('phacelia', 'Bed 1', `${SEASON}-03-20`)] };
    const { beds: drafts } = drafted(
      inputFor(list(['winter-radish', lots]), { ...records, ...sown }),
    );
    const [bed] = drafts;
    expect(
      daysBetween(bed?.standing[0]?.until ?? '', bed?.placements[0]?.from ?? ''),
    ).toBeGreaterThanOrEqual(REST);
  });

  it('has no warning when the same family was in another part of the bed', () => {
    const start = { from: `${SEASON}-08-25`, to: `${SEASON}-08-31` };
    const items = list('kohlrabi', ['winter-radish', { start }]);
    const all = placements(drafted(inputFor(items, plot({ beds: oneBed }))));
    const radish = all.find(({ item }) => item.id === 'winter-radish');
    expect(all).toHaveLength(2);
    expect(consOf(radish)).toEqual([]);
  });

  it('is no longer picked from once the crop is out', () => {
    const items = proposed(inputFor(list('cauliflower', 'leek', 'carrot', 'pea'), starterPlot()));
    for (const { harvest, until } of placements(drafting(inputFor(items, starterPlot())).draft)) {
      expect((harvest?.to ?? '') <= until).toBe(true);
    }
  });
});

it('leaves a crop locked that is asked for by name', () => {
  const items = list(['carrot', at('Bed 1', 0, 6, { kept: true })]);
  const [carrot] = proposed(inputFor(items, plot()), { only: new Set(['carrot']) });
  expect(carrot?.place).toMatchObject({ bedId: 'Bed 1', kept: true });
});

it('puts carrots beside what was a small patch of parsley, with a word about it', () => {
  const parsley = grew('parsley', 'Bed 1');
  parsley.region = { type: 'rect', x: 260, y: 0, w: 40, h: 120 };
  const carrots = first(list('carrot'), plot({ beds: oneBed, plantings: [parsley] }));
  expect(carrots?.place.to).toBeLessThanOrEqual(10);
  expect(carrots?.cons).toEqual([]);
  expect(carrots?.notes.map(({ kind }) => kind)).toEqual(['text', 'text']);
  expect(carrots?.pros.map(({ kind }) => kind)).not.toContain('rotation-clear');
});

it('does not mind potatoes or tomatoes before peppers and aubergines', () => {
  const records = plot({ beds: oneBed, plantings: [grew('tomato', 'Bed 1')] });
  for (const id of ['aubergine', 'sweet-pepper']) {
    const said = first(list(id), records);
    expect(said?.cons.map(({ title }) => title)).not.toContain('Its family was here lately');
    expect(said?.notes.map(({ kind }) => kind)).not.toContain('rotation');
    expect(said?.pros.map(({ kind }) => kind)).not.toContain('rotation-clear');
  }
});

describe('what stands in the bed already, of the same family', () => {
  const kale = () => {
    const start = { from: `${SEASON}-06-25`, to: `${SEASON}-06-30` };
    return list(['kale', { ...lots, start }]);
  };
  const radish = (from: string, clear: string) =>
    planned('radish', 'Bed 1', from, {
      plan: {
        sowDirect: { from, to: from },
        clear: { from: clear, to: clear },
      },
    });

  it('is told once, and is no warning after a few weeks of radishes', () => {
    const plantings = [radish(`${SEASON}-03-25`, `${SEASON}-04-28`)];
    const amendments = [testAmendment('Bed 1', 'compost', `${SEASON}-03-01`)];
    const there = first(kale(), plot({ beds: oneBed, plantings, amendments }));
    expect(consOf(there)).toEqual([]);
    expect(there?.notes.filter(({ kind }) => kind === 'text')).toHaveLength(1);
  });

  it('is told once with a disease as well', () => {
    const plantings = [radish(`${SEASON}-03-01`, `${SEASON}-06-20`)];
    const problemLogs = [testProblemLog('2018-07-01', 'clubroot', { bedId: 'Bed 1' })];
    const there = first(kale(), plot({ beds: oneBed, plantings, problemLogs }));
    expect(consOf(there)).toEqual(['caution: Disease in the soil']);
  });

  it('counts for as much whatever grows beside it, when it comes later', () => {
    const later = planned('kale', 'Bed 1', `${SEASON}-08-20`, {
      plan: {
        plantOut: { from: `${SEASON}-08-20`, to: `${SEASON}-08-25` },
        clear: { from: `${SEASON}-12-10`, to: `${SEASON}-12-20` },
      },
    });
    const beside = ['lettuce-loose-leaf', 'spinach'].map((id) =>
      planned(id, 'Bed 1', `${SEASON}-08-20`, { plan: later.plan }),
    );
    const consWith = (plantings: Planting[]) =>
      consOf(first(list(['turnip', lots]), plot({ beds: oneBed, plantings })));
    expect(consWith([later])).toEqual(['caution: Its family was here lately']);
    expect(consWith([later, ...beside])).toEqual(consWith([later]));
  });
});

describe('what the list comes to', () => {
  it('is said without the rest of the draft, and is the same', () => {
    const now = drafting(inputFor(list('leek', ['carrot', { amount: 'lots' }]), plot()));
    expect(now.need).toEqual({ asked: now.draft.asked, room: now.draft.room });
  });

  it('is a number of plants, which grows with the amount', () => {
    const plants = (over: Partial<GrowItem>) =>
      drafting(inputFor(list(['leek', over]), plot())).plantsOf('leek')?.plants ?? 0;
    expect(plants({ amount: 'little' })).toBeGreaterThan(0);
    expect(plants({})).toBeGreaterThan(plants({ amount: 'little' }));
    expect(plants({ amount: 'lots' })).toBeGreaterThan(plants({}));
  });

  it('is no number for what is scattered, or what is not on the list', () => {
    const now = drafting(inputFor(list('phacelia'), plot()));
    expect(now.plantsOf('phacelia')).toBeNull();
    expect(now.plantsOf('leek')).toBeNull();
  });
});

describe('a better bed that others have', () => {
  const fed = plot({ amendments: [testAmendment('Bed 1', 'manure', '2026-11-08')] });
  const passed = (items: GrowItem[]) => {
    const input = inputFor(items, fed);
    return items.map(({ id }) => drafting(input).passedOver(id));
  };

  it('is named with what is there', () => {
    const [squash, leek] = passed(
      list(['winter-squash', at('Bed 1', 0, 12)], ['leek', at('Bed 2', 0, 6)]),
    );
    expect(squash).toBeNull();
    expect(leek).toMatchObject({ bed: { id: 'Bed 1' }, crops: [{ id: 'winter-squash' }] });
  });

  it('is not named when there is room in it, nor for a crop that its owner keeps where it is', () => {
    expect(passed(list(['leek', at('Bed 2', 0, 6)]))).toEqual([null]);
    const kept = list(
      ['winter-squash', at('Bed 1', 0, 12)],
      ['leek', at('Bed 2', 0, 6, { kept: true })],
    );
    expect(passed(kept)[1]).toBeNull();
  });
});
