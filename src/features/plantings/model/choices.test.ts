import { describe, expect, it } from 'vitest';
import { bedHistory } from '@/domain/rotation';
import { allCrops, apple, frost, garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import type { GrowItem } from '@/domain/types';
import { testRotation } from '@/test/growing';
import { cropOptions, listedAmong, listedOptions, type OptionContext } from './choices';
import { aRow } from './test-grown';

const at = (today: string, over: Partial<OptionContext> = {}): OptionContext => ({
  frost,
  today,
  history: [],
  diseases: [],
  ...over,
});
const crops = [...allCrops, apple];
const cropOf = (id: string) => crops.find((c) => c.id === id);
const listed = (today: string, query = '', over: Partial<OptionContext> = {}) =>
  cropOptions(crops, query, at(today, over));

describe('the crops to choose from', () => {
  it('start with what can be started now, then the rest by when it can', () => {
    const all = listed('2027-04-10');
    const open = all.filter((o) => o.isOpen);
    expect(all.slice(0, open.length)).toEqual(open);
    expect(open.map((o) => o.crop.id)).toEqual(
      expect.arrayContaining(['leek', 'lettuce', 'parsnip']),
    );
    const later = all.slice(open.length).map((o) => o.window.from);
    expect(later).toEqual([...later].sort());
  });

  it('leave out trees, which go on the plot and not in a bed', () => {
    expect(listed('2027-04-10', 'apple')).toEqual([]);
    expect(listed('2027-04-10').some((o) => o.crop.id === 'apple')).toBe(false);
  });

  it('put what the bed is not ready for last among those that can start now', () => {
    const leeks = aRow(leek, {
      seasonYear: 2026,
      actual: { plantOut: '2026-06-01', clear: '2026-12-20' },
      plan: {},
    });
    const history = bedHistory('bed', testRotation([leeks], { crops: cropOf }), 2028);
    const all = listed('2027-03-20', '', { history });
    const at = (id: string) => all.findIndex((o) => o.crop.id === id);
    expect(all[at('leek')]?.rotation).toMatchObject({ level: 'caution', lastYear: 2026 });
    expect(at('leek')).toBeGreaterThan(at('parsnip'));
    // Garlic would only go in next autumn, for the year after.
    expect(all[at('garlic')]?.rotation.level).toBe('caution');
    expect(all[at('lettuce')]?.rotation.level).toBe('ok');
  });

  it('are found by name and by variety, best match first', () => {
    const musselburgh = { id: 'musselburgh', name: 'Musselburgh' };
    const varied = [garlic, lettuce, { ...leek, varieties: [musselburgh] }];
    const [found] = cropOptions(varied, 'mussel', at('2027-01-05'));
    expect(found).toMatchObject({ crop: { id: 'leek' }, variety: { id: 'musselburgh' } });
    expect(cropOptions(varied, 'garlic', at('2027-01-05')).map((o) => o.crop.id)).toEqual([
      'garlic',
    ]);
  });
});

describe('the crops that the grow list has for a bed', () => {
  const item = (cropId: string, over: Partial<GrowItem> = {}): GrowItem => ({
    id: cropId,
    plotId: 'plot',
    cropId,
    seasonYear: 2027,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
    ...over,
  });
  const options = (
    items: GrowItem[],
    {
      today = '2027-01-05',
      plantings = [] as { growItemId: string }[],
      over = {} as Partial<OptionContext>,
    } = {},
  ) =>
    listedOptions(
      items,
      plantings,
      { crop: cropOf, variety: () => undefined },
      at(today, over),
    ).map(({ item: { id }, words, rotation }) => ({ id, words, level: rotation.level }));

  it('are in the order in which they are started, each at the time it is wanted', () => {
    const june = { from: '2027-06-01', to: '2027-06-30' };
    const found = options([item('lettuce', { start: june }), item('parsnip'), item('leek')]);
    expect(found).toEqual([
      { id: 'leek', words: 'Sow indoors from mid Feb', level: 'ok' },
      { id: 'parsnip', words: expect.stringMatching(/^Sow outdoors from /), level: 'ok' },
      { id: 'lettuce', words: 'Sow outdoors in June', level: 'ok' },
    ]);
  });

  it('leave out what has a bed, trees, what the library does not know, and what is too late', () => {
    const items = [item('leek'), item('apple'), item('gone'), item('garlic')];
    const ids = (more: Parameters<typeof options>[1]) => options(items, more).map(({ id }) => id);
    expect(ids({ plantings: [{ growItemId: 'garlic' }] })).toEqual(['leek']);
    expect(ids({ today: '2027-11-01' })).toEqual([]);
  });

  it('are found by a search for the crop, for its variety or for a name of its own', () => {
    const all = listedOptions(
      [
        item('leek', { id: 'any' }),
        item('leek', { id: 'known', varietyId: 'musselburgh', varietyName: 'Musselburgh' }),
        item('leek', { id: 'own', varietyName: 'From Dad' }),
        item('garlic'),
      ],
      [],
      { crop: cropOf, variety: () => undefined },
      at('2027-01-05'),
    );
    const found = (query: string, options: Parameters<typeof listedAmong>[1]) =>
      listedAmong(all, options, query).map(({ item: { id } }) => id);
    const crop = leek;
    expect(found('lee', [{ crop, variety: undefined }])).toEqual(['any', 'known', 'own']);
    const musselburgh = { id: 'musselburgh', name: 'Musselburgh' };
    expect(found('mussel', [{ crop, variety: musselburgh }])).toEqual(['any', 'known']);
    const oarsman = { id: 'oarsman', name: 'Oarsman' };
    expect(found('oarsman', [{ crop, variety: oarsman }])).toEqual(['any']);
    expect(found('from dad', [])).toEqual(['own']);
  });

  it('say what the bed is not ready for', () => {
    const leeks = aRow(leek, {
      seasonYear: 2026,
      actual: { plantOut: '2026-06-01', clear: '2026-12-20' },
      plan: {},
    });
    const history = bedHistory('bed', testRotation([leeks], { crops: cropOf }), 2028);
    const found = options([item('leek'), item('lettuce')], { over: { history } });
    expect(found.map(({ id, level }) => `${id} ${level}`)).toEqual(['leek caution', 'lettuce ok']);
  });
});
