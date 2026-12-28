import { describe, expect, it } from 'vitest';
import { inputFor, list, starterPlot } from '../../test/drafting';
import { boardOf, sortOut } from './board';
import { search } from './search';

describe('the search for the best plan', () => {
  const items = list(
    'potato-first-early',
    'potato-maincrop',
    'garlic',
    'onion',
    'leek',
    'climbing-french-bean',
    'runner-bean',
    'pea',
    'broad-bean',
    'carrot',
    'beetroot',
    'parsnip',
    'sweetcorn',
    'winter-squash',
    'courgette',
    'calabrese',
    'cavolo-nero',
    'purple-sprouting-broccoli',
    'lettuce-loose-leaf',
    'radish',
    'spinach',
    'chard',
    'tomato',
    'florence-fennel',
    'swede',
  );
  const input = inputFor(items, starterPlot());
  const { wanted } = sortOut(input);
  const run = (budget?: number) => {
    const board = boardOf(wanted, input);
    const arranger = board.arrangerFor(() => true);
    const { sizeOf, worthOf } = board;
    const free = wanted.map((_, crop) => crop);
    const beds = search(arranger, {
      sizeOf,
      worthOf,
      kept: new Map(),
      free,
      ...(budget !== undefined && { budget }),
    });
    const points = beds.reduce((sum, entries, site) => {
      const plan = arranger.settle(site, entries);
      expect(plan).not.toBeNull();
      return sum + (plan?.points ?? 0) + entries.reduce((s, e) => s + worthOf(e.crop), 0);
    }, 0);
    return { beds, points, effort: arranger.effort() };
  };

  it('is over after a set amount of work, for 25 crops on nine beds', () => {
    const { effort, beds } = run();
    // The last round can go over it a little.
    expect(effort).toBeLessThan(18_000);
    // Together they ask for a little more ground than there is.
    expect(beds.flat().length).toBeGreaterThanOrEqual(23);
  });

  it('finds something better than each crop in its best place in turn', () => {
    expect(run().points).toBeGreaterThan(run(0).points);
  });
});
