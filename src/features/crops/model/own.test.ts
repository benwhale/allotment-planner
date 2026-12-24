import { describe, expect, it } from 'vitest';
import { buildCatalogue, builtInCatalogue, builtInCrops } from '@/data/crops';
import { nextPlan, referenceFrost, resolveMethod } from '@/domain/schedule';
import { type Crop, CropSchema, VarietySchema } from '@/domain/types';
import {
  cropFrom,
  faultsOf,
  idFor,
  type Packet,
  packetOf,
  varietyFrom,
  varietyPacketOf,
} from './own';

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

describe('a crop from a packet', () => {
  it('has the months, the spacing and the family that the packet says', () => {
    const own = cropFrom(oca, crop('potato-maincrop'), 'oca');
    expect(CropSchema.parse(own)).toEqual(own);
    expect(own).toMatchObject({
      id: 'oca',
      name: 'Oca',
      rotationGroup: 'flexible',
      family: 'other',
      spacing: { inRowCm: 45, betweenRowCm: 60 },
      quality: 'unreviewed',
      problems: [],
    });
    const [method] = own.methods;
    expect(method).toMatchObject({
      id: 'tubers',
      sowDates: ['04-01', '05-31'],
      harvestDates: ['11-01', '12-31'],
    });
  });

  it('has a name with a capital, as the rest have', () => {
    const own = cropFrom({ ...oca, name: ' elephant garlic ' }, crop('garlic'), 'own');
    expect(own.name).toBe('Elephant garlic');
  });

  it('takes what the packet leaves out from the crop that it is like', () => {
    const like = crop('leek');
    const own = cropFrom({ ...packetOf(like, frost), name: 'Elephant garlic' }, like, 'own');
    expect(own.water).toEqual(like.water);
    expect(own.problems).toEqual(like.problems);
    expect(own.family).toBe(like.family);
    expect(own.varieties).toEqual([]);
    expect(own.methods.map((m) => m.depthCm)).toEqual([1.5, 1.5]);
  });

  it('is planted out when its packet says', () => {
    const packet = { ...oca, indoors: [3, 4], planting: [5, 6], picking: [7, 8, 9] };
    const own = cropFrom(packet, crop('kale'), 'own');
    const [method] = own.methods;
    expect(own.methods).toHaveLength(1);
    if (!method) return;
    const plan = resolveMethod({ crop: own, method }, frost, 2027);
    expect(plan.sowIndoors).toEqual({ from: '2027-03-01', to: '2027-04-30' });
    expect(plan.plantOut?.from.slice(0, 7)).toBe('2027-05');
    expect(plan.firstHarvest?.from).toBe('2027-07-01');
  });

  it('can be sown in two spells, each with the season that follows it', () => {
    const packet = { ...oca, planting: [], outdoors: [3, 4, 8, 9], picking: [6, 7, 10, 11] };
    const own = cropFrom(packet, crop('spinach'), 'own');
    expect(own.methods.map((m) => [m.id, m.sowDates?.[0], m.harvestDates?.[0]])).toEqual([
      ['direct-sow', '03-01', '06-01'],
      ['autumn-direct-sow', '08-01', '10-01'],
    ]);
  });

  it('comes back as it was typed when it is changed later', () => {
    for (const packet of [
      oca,
      { ...oca, indoors: [3, 4], planting: [5, 6] },
      { ...oca, indoors: [2], outdoors: [4, 5, 6], planting: [4], picking: [7, 8, 9, 10] },
      { ...oca, planting: [], outdoors: [9, 10], picking: [4, 5] },
    ]) {
      const own = cropFrom(packet, crop('carrot'), 'own');
      expect(packetOf(own, frost), JSON.stringify(packet)).toEqual(packet);
    }
  });

  it('starts from any crop in the library, and then stays put however often it is saved', () => {
    for (const like of builtInCrops) {
      const first = packetOf(like, frost);
      expect(faultsOf(first), like.id).toEqual({});
      const own = cropFrom(first, like, 'own');
      expect(CropSchema.safeParse(own).error, like.id).toBeUndefined();
      const second = packetOf(own, frost);
      expect(second, like.id).toEqual(packetOf(cropFrom(second, own, 'own'), frost));
      for (const method of own.methods) {
        expect(nextPlan({ crop: own, method }, frost, '2027-01-01'), like.id).toBeTruthy();
      }
    }
  });

  it('works in the catalogue like any other', () => {
    const own = cropFrom(oca, crop('potato-maincrop'), 'oca');
    const catalogue = buildCatalogue([{ crop: own }]);
    expect(catalogue.crop('oca')).toEqual(own);
    expect(catalogue.isCustom('oca')).toBe(true);
  });
});

describe('a packet that cannot be saved', () => {
  it('says what is missing', () => {
    const empty = { ...oca, name: ' ', planting: [] };
    expect(Object.keys(faultsOf(empty))).toEqual(['name', 'outdoors']);
    expect(faultsOf(oca)).toEqual({});
  });

  it('has more spells than the calendar can hold', () => {
    expect(faultsOf({ ...oca, outdoors: [2, 5, 8] }).outdoors).toMatch(/two spells/);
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
  });
});

describe('a variety from a packet', () => {
  it('goes by its age, or by its season when the crop does', () => {
    const lettuce = varietyFrom(
      { name: ' Marvel ', picking: [6], weeks: 10, notes: '' },
      crop('lettuce-loose-leaf'),
      'marvel',
    );
    expect(lettuce).toEqual({ id: 'marvel', name: 'Marvel', daysToMaturity: [63, 77] });
    const apple = varietyFrom(
      { name: 'Ellison’s Orange', picking: [9, 10], weeks: 10, notes: 'Aniseed.' },
      crop('apple'),
      'ellisons-orange',
    );
    expect(apple).toMatchObject({ harvestDates: ['09-01', '10-31'], notes: 'Aniseed.' });
    expect(apple.daysToMaturity).toBeUndefined();
    for (const variety of [lettuce, apple]) expect(VarietySchema.parse(variety)).toEqual(variety);
  });

  it('comes back as it was typed', () => {
    const packet = { name: 'Bijou', picking: [], weeks: 8, notes: 'Red.' };
    expect(varietyPacketOf(varietyFrom(packet, crop('radish'), 'bijou'))).toEqual(packet);
    const pear = { name: 'Beth', picking: [8, 9], weeks: null, notes: '' };
    expect(varietyPacketOf(varietyFrom(pear, crop('pear'), 'beth'))).toEqual(pear);
  });
});
