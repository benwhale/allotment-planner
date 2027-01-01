import { describe, expect, it } from 'vitest';
import { builtInCatalogue as library } from '../../data/crops';
import { bringWords } from '../schedule';
import { aPlanting } from '../schedule/test-crops';
import type { Crop, Planting } from '../types';
import { foretoldTasks } from './foretold';
import { plotTasks } from './gather';
import { aRow, outlook, records } from './test-plot';

describe('foretoldTasks', () => {
  it('has a crop that waits for another as the job itself, with the cover to have ready', () => {
    const row = (cropId: string, over: Partial<Planting>) =>
      aRow(aPlanting(library.crop(cropId) as Crop, { id: cropId, bedId: '1', ...over }));
    const corn = row('sweetcorn', { methodId: 'indoor-sow', actual: { plantOut: '2027-06-01' } });
    const squash = row('winter-squash', {
      methodId: 'indoor-sow',
      plan: { plantOut: { from: '2027-06-02', to: '2027-06-08' } },
      actual: { sowIndoors: '2027-05-01' },
      hostId: 'sweetcorn',
    });
    const plot = records({ plantings: [corn, squash] });
    const at = outlook({ today: '2027-06-03', library });
    const jobs = (all: typeof foretoldTasks) =>
      all(plot, at).filter(({ key }) => key.startsWith('winter-squash:plantOut'));
    expect(jobs(plotTasks)).toMatchObject([{ kind: 'wait', key: 'winter-squash:plantOut:wait' }]);
    const [job] = jobs(foretoldTasks);
    expect(job).toMatchObject({ kind: 'plant-out', key: 'winter-squash:plantOut' });
    expect((job?.window.from ?? '') > '2027-06-03').toBe(true);
    expect(job && bringWords(job)).toMatch(/^Have .* ready to cover them\.$/);
  });
});
