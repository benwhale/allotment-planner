import { describe, expect, it } from 'vitest';
import { buildCatalogue, builtInCatalogue, builtInCrops } from '@/data/crops';
import { nextPlan, referenceFrost, resolveMethod } from '@/domain/schedule';
import { type Crop, CropSchema, VarietySchema } from '@/domain/types';
import {
  checkPacket,
  cropFrom,
  idFor,
  type VarietyPacket,
  varietyFaultsOf,
  varietyFrom,
  varietyPacketOf,
} from './own';
import { type Packet, packetOf } from './packet';

const frost = referenceFrost(2027);
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

/** Oca: a tuber from the Andes that the library does not have. */
const oca: Packet = {
  name: 'Oca',
  indoors: [],
  outdoors: [],
  planting: [4, 5],
  picking: [11, 12],
  inRowCm: 45,
  betweenRowCm: 60,
  group: 'flexible',
  notes: 'Lift after the frost has cut it down.',
};

/** The crop that comes of a packet, for one that grows like a crop in the library. */
const own = (packet: Packet, like: string | Crop, id = 'own') =>
  cropFrom(packet, typeof like === 'string' ? crop(like) : like, id, frost);
const planOf = (made: Crop, i = 0) => {
  const method = made.methods[i];
  if (!method) throw new Error('No such way of growing');
  return resolveMethod({ crop: made, method }, frost, 2027);
};

describe('a crop from a packet', () => {
  it('has the months, the spacing and the family that the packet says', () => {
    const made = own(oca, 'potato-maincrop', 'oca');
    expect(CropSchema.parse(made)).toEqual(made);
    expect(made).toMatchObject({
      id: 'oca',
      name: 'Oca',
      rotationGroup: 'flexible',
      family: 'other',
      spacing: { inRowCm: 45, betweenRowCm: 60 },
      quality: 'unreviewed',
      problems: [],
    });
    expect(made.methods).toHaveLength(1);
    expect(made.methods[0]).toMatchObject({
      id: 'tubers',
      label: 'Plant',
      sowDates: ['04-01', '05-31'],
      harvestDates: ['11-01', '12-31'],
    });
  });

  it('has a name with a capital, as the rest have', () => {
    expect(own({ ...oca, name: ' elephant garlic ' }, 'garlic').name).toBe('Elephant garlic');
  });

  it('takes what the packet leaves out from the crop that it is like', () => {
    const like = crop('leek');
    const made = own({ ...packetOf(like, frost), name: 'Elephant garlic' }, like);
    expect(made.water).toEqual(like.water);
    expect(made.problems).toEqual(like.problems);
    expect(made.family).toBe(like.family);
    expect(made.varieties).toEqual([]);
    expect(made.methods.map((m) => m.depthCm)).toEqual([1.5, 1.5]);
  });

  it('is planted out in the months that its packet says', () => {
    const packet = { ...oca, indoors: [3, 4], planting: [5, 6], picking: [7, 8, 9] };
    const made = own(packet, 'kale');
    expect(made.methods).toHaveLength(1);
    const plan = planOf(made);
    expect(plan.sowIndoors).toEqual({ from: '2027-03-01', to: '2027-04-30' });
    expect(plan.plantOut).toEqual({ from: '2027-05-01', to: '2027-06-30' });
    expect(plan.firstHarvest?.from).toBe('2027-07-01');

    // Over the winter too.
    const winter = own({ ...oca, indoors: [10], planting: [3, 4], picking: [6, 7] }, 'sweet-pea');
    expect(planOf(winter).plantOut).toEqual({ from: '2028-03-01', to: '2028-04-30' });
    // The plants are as old by then as those of its like, unless the packet leaves no time for that.
    expect(made.methods[0]?.weeksToTransplant).toBe(6);
    const quick = own({ ...oca, indoors: [4], planting: [5], picking: [7, 8] }, 'celeriac');
    expect(quick.methods[0]?.weeksToTransplant).toBe(4);
  });

  it('stands in a seedbed first when its like does', () => {
    const packet = { ...oca, outdoors: [4], planting: [6, 7], picking: [10, 11] };
    const made = own(packet, 'leek');
    expect(made.methods.map((m) => [m.id, m.label])).toEqual([
      ['direct-sow', 'Sow in a seedbed, plant out'],
    ]);
    expect(planOf(made).plantOut).toEqual({ from: '2027-06-01', to: '2027-07-31' });
  });

  it('can be started in two spells, each with a name, an id and a season of its own', () => {
    const packet = { ...oca, planting: [], outdoors: [3, 4, 8, 9], picking: [6, 7, 10, 11] };
    const made = own(packet, 'spinach');
    expect(made.methods.map((m) => [m.id, m.sowDates?.[0], m.harvestDates?.[0]])).toEqual([
      ['direct-sow', '03-01', '06-01'],
      ['autumn-direct-sow', '08-01', '10-01'],
    ]);
    expect(made.methods.map((m) => m.label)).toEqual([
      'Sow outdoors from March to April',
      'Sow outdoors from August to September',
    ]);

    // Its spring runners and its autumn ones, whichever its like names first.
    const idsOf = (packet: Packet, like: string) => own(packet, like).methods.map((m) => m.id);
    const twice = { ...oca, planting: [3, 4, 8, 9], picking: [6, 7] };
    expect(idsOf(twice, 'strawberry')).toEqual(['plants', 'autumn-plants']);
    expect(idsOf(twice, 'potato-maincrop')).toEqual(['tubers', 'autumn-sets']);
  });

  it('keeps the way that a planting points at when the other one goes', () => {
    const packet = { ...oca, planting: [], outdoors: [3, 4, 8, 9], picking: [6, 7, 10, 11] };
    const both = own(packet, 'spinach');
    const autumn = own({ ...packet, outdoors: [9, 10], picking: [4, 5] }, both);
    expect(autumn.methods.map((m) => m.id)).toEqual(['autumn-direct-sow']);
    // Frost holds the first of these back until the second, but they are not taken for each other.
    const tender = own({ ...oca, planting: [3, 5] }, 'buckwheat');
    expect(own(packetOf(tender, frost, true), tender)).toEqual(tender);
  });

  it('comes back as it was typed when it is changed later', () => {
    for (const packet of [
      oca,
      { ...oca, indoors: [3, 4], planting: [5, 6] },
      { ...oca, indoors: [3, 4], planting: [6] },
      { ...oca, indoors: [2], outdoors: [4, 5, 6], planting: [4], picking: [7, 8, 9, 10] },
      { ...oca, planting: [], outdoors: [9, 10], picking: [4, 5] },
    ]) {
      for (const like of ['carrot', 'tomato', 'leek', 'strawberry', 'broad-bean']) {
        // A leek stands in a seedbed, so its planting out would have to follow the last sowing.
        if (like === 'leek' && packet.outdoors.length > 0) continue;
        expect(packetOf(own(packet, like), frost, true), like).toEqual(packet);
      }
    }
  });

  it('keeps empty what was left empty, and works it out from the age of the plants', () => {
    const packet = { ...oca, indoors: [3, 4], outdoors: [5, 6], planting: [], picking: [] };
    const made = own(packet, 'cavolo-nero');
    expect(made.methods).toHaveLength(2);
    for (const method of made.methods) {
      expect(method.plantOutWeeks).toBeUndefined();
      expect(method.harvestDates).toBeUndefined();
    }
    const again = packetOf(made, frost, true);
    expect(again).toEqual(packet);
    expect(own(again, made)).toEqual(made);
  });

  it('keeps the season of the perennial that it grows like, to the day, when it says none', () => {
    for (const like of ['apple', 'asparagus', 'strawberry']) {
      const packet = { ...packetOf(crop(like), frost), name: 'Mine', picking: [] };
      const made = own(packet, like);
      expect(made.perennial).toEqual(crop(like).perennial);
      expect(packetOf(made, frost, true).picking, like).toEqual([]);
      expect(own(packetOf(made, frost, true), made)).toEqual(made);
    }
    const typed = own({ ...packetOf(crop('apple'), frost), picking: [8, 9] }, 'apple');
    expect(packetOf(typed, frost, true).picking).toEqual([8, 9]);
  });

  it('starts from any crop in the library, and is the same after a save', () => {
    for (const like of builtInCrops) {
      const packet = packetOf(like, frost);
      const made = own(packet, like);
      expect(CropSchema.safeParse(made).error, like.id).toBeUndefined();
      expect(packetOf(made, frost), like.id).toEqual(packet);
      for (const key of ['id', 'label'] as const) {
        expect(new Set(made.methods.map((m) => m[key])).size, like.id).toBe(made.methods.length);
      }
      for (const method of made.methods) {
        expect(nextPlan({ crop: made, method }, frost, '2027-01-01'), like.id).toBeTruthy();
      }
    }
  });

  it('works in the catalogue like any other', () => {
    const made = own(oca, 'potato-maincrop', 'oca');
    const catalogue = buildCatalogue([{ crop: made }]);
    expect(catalogue.crop('oca')).toEqual(made);
    expect(catalogue.isCustom('oca')).toBe(true);
  });
});

describe('what the form says about a packet', () => {
  const check = (change: Partial<Packet>, like: string) =>
    checkPacket({ ...oca, planting: [], ...change }, crop(like), frost);

  it('is how the plan works out what is left empty', () => {
    expect(check({ indoors: [3], picking: [] }, 'kale')).toEqual({
      faults: {},
      hints: {
        planting: 'Left empty, it is planted out at about 6 weeks old.',
        picking: 'Left empty, it is worked out from the day it was started.',
      },
    });
    expect(check({ indoors: [3], planting: [5], picking: [7] }, 'kale').hints).toEqual({});
  });

  it('is that frost holds it back', () => {
    const waits = 'Frost can harm it, so your plan has it out from late May.';
    const raised = { indoors: [3], planting: [4], picking: [8, 9] };
    expect(check(raised, 'tomato')).toEqual({ faults: {}, hints: { planting: waits } });
    expect(check({ planting: [4], picking: [8, 9] }, 'tomato').hints).toEqual({ planting: waits });
    // Seed potatoes lie safe in the ground.
    expect(check({ planting: [4], picking: [8, 9] }, 'potato-maincrop').hints).toEqual({});
  });

  it('is that it cannot be ready so early', () => {
    const packet = { indoors: [2, 3, 4], planting: [3, 4, 5], picking: [5, 6, 7] };
    expect(check(packet, 'sweet-pepper').faults).toEqual({
      picking: 'It cannot be ready that early in the year. Start with a later month.',
    });
    // What stands over winter is picked in the next spring.
    const sprouting = { indoors: [4, 5], planting: [6, 7], picking: [2, 3, 4] };
    expect(check(sprouting, 'purple-sprouting-broccoli').faults).toEqual({});
  });

  it('is nothing against what the library starts from', () => {
    for (const like of builtInCrops) {
      expect(checkPacket(packetOf(like, frost), like, frost).faults, like.id).toEqual({});
    }
  });
});

describe('an id', () => {
  it('is the name in plain letters, and new', () => {
    const taken = new Set(['leek', 'leek-2']);
    const has = (id: string) => taken.has(id);
    expect(idFor('Leek', has)).toBe('leek-3');
    expect(idFor('Rosa Bianca (aubergine)', has)).toBe('rosa-bianca-aubergine');
    expect(idFor('Précoce d’Argenteuil', has)).toBe('precoce-d-argenteuil');
    expect(idFor('水菜', has)).toBe('own');
    // The form has that address.
    expect(idFor('New', has)).toBe('new-2');
  });
});

describe('a variety from a packet', () => {
  const blank = (cropId: string) => varietyPacketOf(undefined, crop(cropId));

  it('goes by its age, or by its season when the crop does', () => {
    const lettuce = varietyFrom(
      { ...blank('lettuce-loose-leaf'), name: ' Marvel ', picking: [6], weeks: 10 },
      crop('lettuce-loose-leaf'),
      'marvel',
    );
    expect(lettuce).toEqual({ id: 'marvel', name: 'Marvel', daysToMaturity: [63, 77] });
    const apple = varietyFrom(
      {
        ...blank('apple'),
        name: 'Ellison’s Orange',
        picking: [9, 10],
        weeks: 10,
        notes: 'Aniseed.',
      },
      crop('apple'),
      'ellisons-orange',
    );
    expect(apple).toMatchObject({ harvestDates: ['09-01', '10-31'], notes: 'Aniseed.' });
    expect(apple.daysToMaturity).toBeUndefined();
    for (const variety of [lettuce, apple]) expect(VarietySchema.parse(variety)).toEqual(variety);
  });

  it('is only for the ways of growing that suit it, unless all of them do', () => {
    const beans = crop('broad-bean');
    const packet = { ...blank('broad-bean'), name: 'Grano Violetto' };
    expect(packet.ways).toEqual(['direct-sow', 'indoor-sow', 'autumn-direct-sow']);
    expect(varietyFrom(packet, beans, 'own')).toEqual({ id: 'own', name: 'Grano Violetto' });
    const autumn = { ...packet, ways: ['autumn-direct-sow' as const] };
    const variety = varietyFrom(autumn, beans, 'own');
    expect(variety.methods).toEqual([{ id: 'autumn-direct-sow' }]);
    expect(VarietySchema.parse(variety)).toEqual(variety);
    expect(varietyPacketOf(variety, beans)).toEqual(autumn);
  });

  it('has a name, a way of growing and one season', () => {
    const faults = (cropId: string, picking: number[], over = {}) =>
      varietyFaultsOf({ ...blank(cropId), picking, ...over }, crop(cropId));
    const noWays = { ways: [] };
    expect(Object.keys(faults('apple', [6, 9], noWays))).toEqual(['name', 'ways', 'picking']);
    // Lettuces go by their age, so that field is not there.
    expect(Object.keys(faults('lettuce-loose-leaf', [6, 9]))).toEqual(['name']);
    expect(faults('pear', [8, 9], { name: 'Beth' })).toEqual({});
  });

  it('comes back as it was typed', () => {
    const again = (cropId: string, packet: VarietyPacket) =>
      varietyPacketOf(varietyFrom(packet, crop(cropId), 'own'), crop(cropId));
    const radish = { ...blank('radish'), name: 'Bijou', weeks: 8, notes: 'Red.' };
    expect(again('radish', radish)).toEqual(radish);
    const pear = { ...blank('pear'), name: 'Beth', picking: [8, 9] };
    expect(again('pear', pear)).toEqual(pear);
  });
});
