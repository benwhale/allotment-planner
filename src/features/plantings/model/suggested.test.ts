/** The form has to say the same as the suggestion that led to it. */
import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { datesFromText, datesToText } from '@/domain/grow-list/dates-text';
import { firstStage } from '@/domain/schedule';
import { suggestForBed } from '@/domain/suggest';
import type { CropMethod, GrowItem, ISODate, Planting } from '@/domain/types';
import { frost, list, planned, planting, plot } from '@/test/drafting';
import { createJoin, placeIn } from './grown';
import { askedOn } from './known';
import { begunWith, knownFor, proposalFor } from './subject';
import { growBy, type Own } from './when';

/** The dates of each suggestion for the bed, and the form as it opens with them. */
function datesFor(plantings: Planting[], today: ISODate, items: GrowItem[] = []) {
  const records = plot({ plantings });
  const [bed] = records.beds;
  if (!bed) throw new Error('There should be a bed');
  const { crops } = builtInCatalogue;
  const asked = { crops, items, packets: [], records, frost, today };
  const { suggestions = [] } = suggestForBed(bed.id, today, asked, 200) ?? {};
  const growing = { catalogue: builtInCatalogue, beds: records.beds, harvests: [], frost, today };
  const place = placeIn(bed, createJoin()(plantings, growing), growing);
  return suggestions.map(({ crop, variety, methodId, dated, item }) => {
    const dates = datesFromText(datesToText(dated));
    const method = crop.methods.find(({ id }) => id === methodId);
    const subject = { crop, method, dates, ...(item && { item }) };
    const own = begunWith(knownFor(subject, bed, place).own, subject);
    const { sowings } = proposalFor({ crop, variety }, own, place);
    return {
      crop: crop.id,
      way: { crop, own, place },
      suggested: dated.plan,
      form: sowings[0]?.plan,
      pinned: dated.pinned.length > 0,
    };
  });
}

describe('the dates that the form opens with', () => {
  it('are those of the suggestion, with a later crop planned in the bed', () => {
    const dates = datesFor([planned('kale', 'Bed 1', '2027-06-01')], '2027-04-12');
    expect(dates.length).toBeGreaterThan(5);
    for (const { crop, suggested, form } of dates)
      expect({ crop, ...form }).toEqual({ crop, ...suggested });
  });

  it('are those of the suggestion, for what is planted out once the ground is free', () => {
    const cabbage = planting('summer-cabbage', 'Bed 1', {
      seasonYear: 2027,
      plan: { clear: { from: '2027-07-01', to: '2027-07-01' } },
      actual: { plantOut: '2027-04-20' },
    });
    const dates = datesFor([cabbage], '2027-05-20');
    expect(dates.some(({ pinned }) => pinned)).toBe(true);
    for (const { crop, suggested, form } of dates)
      expect({ crop, ...form }).toEqual({ crop, ...suggested });
  });

  it('are those of the suggestion, for a crop that the grow list has another time for', () => {
    const items = list(['beetroot', { start: { from: '2027-07-01', to: '2027-07-31' } }]);
    const kale = planned('kale', 'Bed 1', '2027-08-20');
    const beetroot = datesFor([kale], '2027-04-12', items).find(({ crop }) => crop === 'beetroot');
    expect(beetroot?.form).toEqual(beetroot?.suggested);
    expect(beetroot?.form).toBeDefined();
  });

  it('make way for the time on the grow list when it is grown in another way', () => {
    const july = { from: '2027-07-01', to: '2027-07-31' };
    const items = list(['beetroot', { start: july }]);
    const found = datesFor([], '2027-04-12', items).find(({ crop }) => crop === 'beetroot');
    if (!found) throw new Error('It should be there');
    const { crop, own, place } = found.way;
    const other = crop.methods.find(({ id }) => id !== own.method?.id) as CropMethod;
    const now = { ...own, ...growBy(other, {}) };
    const { sowings } = proposalFor({ crop, variety: undefined }, now, place);
    expect(sowings[0]?.plan[firstStage(other)]?.from.slice(0, 7)).toBe('2027-07');
    // Only the way was asked for, and the month is still what it was.
    const filled = (own: Own) => ({ own, variety: {} });
    const planted = { crop, methodId: other.id, variety: {} };
    expect(askedOn(filled(own), filled(own), planted)).toEqual({});
    expect(askedOn(filled(now), filled(own), planted)).toEqual({ methodId: other.id, start: july });
  });
});
