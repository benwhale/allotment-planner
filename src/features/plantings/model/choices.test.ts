import { describe, expect, it } from 'vitest';
import { bedHistory } from '@/domain/rotation';
import { allCrops, apple, frost, garlic, leek, lettuce } from '@/domain/schedule/test-crops';
import { cropOptions, type OptionContext, startWords } from './choices';
import { aRow } from './test-grown';

const at = (today: string, over: Partial<OptionContext> = {}): OptionContext => ({
  frost,
  today,
  history: [],
  diseases: [],
  ...over,
});
const crops = [...allCrops, apple];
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

  it('say what to do and until when', () => {
    const words = (today: string, id: string) => {
      const option = listed(today).find((o) => o.crop.id === id);
      return option && startWords(option, today);
    };
    expect(words('2027-01-05', 'leek')).toBe('Sow indoors from mid Feb');
    expect(words('2027-03-20', 'leek')).toBe('Sow indoors now, until early May');
    // With little time left, the day counts.
    expect(words('2027-04-28', 'leek')).toMatch(/^Sow indoors now, until \w{3} \d May$/);
    expect(words('2027-06-01', 'garlic')).toMatch(/^Plant from /);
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
    const lookup = (id: string) => crops.find((c) => c.id === id);
    const history = bedHistory('bed', { plantings: [leeks], crops: lookup }, 2028);
    const all = listed('2027-03-20', '', { history });
    const at = (id: string) => all.findIndex((o) => o.crop.id === id);
    expect(all[at('leek')]?.rotation).toMatchObject({ level: 'avoid', lastYear: 2026 });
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
