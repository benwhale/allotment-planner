import { describe, expect, it } from 'vitest';
import { aBed } from '../tasks/test-plot';
import type { ISODate, Planting } from '../types';
import { seasonGuards } from './guards';
import { type ForecastRecords, plotForecasts } from './plot';
import { grown, outlookOn, picked, recordsOf } from './test-season';

const squash = grown('winter-squash', 'indoor-sow', '2027-05-01', {
  actual: { sowIndoors: '2027-05-01', plantOut: '2027-06-08' },
});
const remind = (today: ISODate, plantings: Planting[], over: Partial<ForecastRecords> = {}) =>
  seasonGuards(plotForecasts(recordsOf({ plantings, ...over }), outlookOn(today)).plantings);

describe('the last fruit worth keeping', () => {
  it('has a day, counted back from the usual first frost', () => {
    expect(remind('2027-07-20', [squash])).toEqual([
      {
        key: 'winter-squash:last-fruit',
        kind: 'care',
        title: 'Take new flowers and small fruit off the winter squashes',
        // 65 days before mid October.
        window: { from: '2027-08-11', to: '2027-08-25' },
        plantingId: 'winter-squash',
        bedId: '1',
        reasons: [
          { kind: 'ends-with', what: 'frost', date: '2027-10-15' },
          {
            kind: 'text',
            text: 'What sets now will not ripen in time, and the rest will do better',
          },
        ],
      },
    ]);
  });

  it('comes later under cover, where the frost does too', () => {
    const [task] = remind('2027-07-20', [squash], { beds: [aBed('1', { cover: 'polytunnel' })] });
    expect(task && task.window.from > '2027-08-11').toBe(true);
  });

  it('is over when its days are, and when the squashes are in or never went out', () => {
    expect(remind('2027-08-26', [squash])).toEqual([]);
    const harvests = [picked('winter-squash', '2027-08-15', { final: true })];
    expect(remind('2027-08-16', [squash], { harvests })).toEqual([]);
    expect(remind('2027-05-10', [grown('winter-squash', 'indoor-sow', '2027-05-01')])).toEqual([]);
  });

  it('is only for what has to ripen for the store', () => {
    const others = [
      grown('courgette', 'direct-sow', '2027-05-28'),
      grown('sweetcorn', 'direct-sow', '2027-05-20'),
      grown('onion', 'sets', '2027-04-01'),
    ];
    expect(remind('2027-08-12', others)).toEqual([]);
  });
});
