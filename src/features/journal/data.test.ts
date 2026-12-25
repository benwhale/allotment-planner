import { expect, it } from 'vitest';
import { builtInCatalogue as library } from '@/data/crops';
import { placePlantings } from '@/domain/tasks';
import { aRow, outlook, records } from '@/domain/tasks/test-plot';
import type { Planting } from '@/domain/types';
import { clearedLately, writable } from './data';

const row = (id: string, cropId: string, actual: Planting['actual']) =>
  aRow({
    id,
    plotId: 'plot',
    bedId: '1',
    cropId,
    methodId: 'direct-sow',
    layout: 'rows',
    plan: {},
    actual,
    seed: 1,
    seasonYear: 2027,
  } as Planting);

it('offers what stands there now first, and what was cleared in the last two weeks after it', () => {
  const plantings = [
    row('gone', 'carrot', { sowDirect: '2027-04-01', clear: '2027-07-01' }),
    row('lately', 'lettuce-loose-leaf', { sowDirect: '2027-04-20', clear: '2027-08-01' }),
    row('now', 'dwarf-french-bean', { sowDirect: '2027-05-20' }),
  ];
  const view = outlook({ today: '2027-08-06', library });
  const found = writable(placePlantings(records({ plantings }), view));
  expect(found.map((one) => [one.planting.id, clearedLately(one)])).toEqual([
    ['now', null],
    ['lately', '2027-08-01'],
  ]);
});
