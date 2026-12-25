import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '@/data/crops';
import { referenceFrost } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import { faultsOf, isRaised, type Packet, packetOf, waysIn } from './packet';

const frost = referenceFrost(2027);
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
const monthsOn = (id: string) => {
  const { indoors, outdoors, planting, picking } = packetOf(crop(id), frost);
  return { indoors, outdoors, planting, picking };
};

describe('what a crop would say on its packet', () => {
  it('is when to sow it, plant it out and pick it', () => {
    expect(monthsOn('tomato')).toEqual({
      indoors: [3, 4],
      outdoors: [],
      planting: [5],
      picking: [7, 8, 9, 10],
    });
    expect(monthsOn('carrot')).toMatchObject({ indoors: [], planting: [] });
  });

  it('counts the weeks of an autumn way from the first frost', () => {
    expect(monthsOn('spring-cabbage')).toMatchObject({ indoors: [7, 8], planting: [9, 10] });
    expect(monthsOn('sweet-pea').planting).toEqual([3, 4, 5]);
  });

  it('is about the seed when a crop can be raised from it, and not about sets as well', () => {
    // Onion sets go in until November, and plants raised in late summer only until early October.
    expect(monthsOn('onion').planting).toEqual([3, 4, 9, 10]);
    expect(monthsOn('garlic').planting).toContain(11);
  });

  it('has the planting out of what stands in a seedbed first', () => {
    expect(isRaised(packetOf(crop('leek'), frost), crop('leek'))).toBe(true);
    expect(isRaised(packetOf(crop('carrot'), frost), crop('carrot'))).toBe(false);
  });
});

describe('a packet that cannot be saved', () => {
  const lettuce = crop('lettuce-loose-leaf');
  const packet: Packet = {
    name: 'Freckles',
    indoors: [3, 4],
    outdoors: [],
    planting: [5, 6],
    picking: [6, 7, 8],
    inRowCm: 25,
    betweenRowCm: 30,
    group: 'flexible',
    notes: '',
  };
  const faults = (change: Partial<Packet>, like = lettuce) =>
    faultsOf({ ...packet, ...change }, like);

  it('says what is missing', () => {
    expect(faults({})).toEqual({});
    expect(Object.keys(faults({ name: ' ', indoors: [], planting: [] }))).toEqual([
      'name',
      'outdoors',
    ]);
  });

  it('has more spells than fit in a year', () => {
    expect(faults({ indoors: [], planting: [], outdoors: [2, 5, 8] }).outdoors).toMatch(
      /two spells/,
    );
  });

  it('plants out before it sows, or stops before it has sown the last', () => {
    expect(faults({ indoors: [3, 4, 5, 6, 7], planting: [4, 5] }).planting).toBe(
      'It is sown from March to July, so planting out has to last as long.',
    );
    for (const planting of [[2, 3, 4, 5], [2], [1, 2]]) {
      expect(faults({ planting }).planting).toBe('It cannot be planted out before it is sown.');
    }
    // The start of a spell would be lost, however soon after the last sowing it comes.
    const before = 'It cannot be planted out before it is sown.';
    const kale = crop('cavolo-nero');
    expect(faults({ indoors: [4], planting: [1, 2, 3, 4, 5, 6] }, kale).planting).toBe(before);
    expect(faults({ indoors: [3], planting: [12, 1, 2, 3, 4, 5, 6] }).planting).toBe(before);
    const two = { indoors: [2], outdoors: [6], planting: [1, 2, 3, 4, 5, 6, 7, 8] };
    expect(faults(two, kale).planting).toBe(before);
    // Sown in autumn and planted out in spring is fine.
    expect(faults({ indoors: [10, 11], planting: [3, 4], picking: [6, 7] })).toEqual({});
  });

  it('can plant out two sowings in one spell', () => {
    const two = { indoors: [3, 4], outdoors: [5, 6], planting: [4, 5, 6, 7, 8], picking: [9, 10] };
    const kale = crop('cavolo-nero');
    expect(faults(two, kale)).toEqual({});
    expect(waysIn({ ...packet, ...two }, kale).map(({ out }) => out)).toEqual([
      [4, 8],
      [5, 8],
    ]);
  });

  it('has months that nothing leads to, which would be lost', () => {
    expect(faults({ planting: [5, 6, 9] }).planting).toBe(
      'Nothing is sown for planting out in September.',
    );
    expect(faults({ picking: [6, 7, 10, 11] }).picking).toBe(
      'Nothing is sown or planted for October to November. Join the months up, or say when that is started.',
    );
    // With a second sowing they belong to that.
    expect(faults({ indoors: [3, 4, 8], planting: [5, 6, 9], picking: [6, 7, 10, 11] })).toEqual(
      {},
    );
    // What stays for years can have two seasons.
    expect(faults({ indoors: [], planting: [11], picking: [6, 9] }, crop('strawberry'))).toEqual(
      {},
    );
  });

  it('is none of those that the library starts from', () => {
    for (const like of builtInCrops) {
      expect(faultsOf(packetOf(like, frost), like), like.id).toEqual({});
    }
  });
});
