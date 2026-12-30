import { describe, expect, it } from 'vitest';
import {
  drafted,
  inputFor,
  list,
  placements,
  planned,
  planting,
  plot,
  proposed,
  starterPlot,
} from '../../test/drafting';
import { testBed } from '../../test/growing';
import type { GrowItem, Planting } from '../types';
import { type HelperIdea, helperIdeas } from '.';

const oneBed = (plantings: Planting[] = [], over = {}) =>
  plot({ beds: [testBed('Bed 1', over)], plantings });
const ideas = (items: GrowItem[], records = oneBed(), over = {}) => {
  const input = inputFor(items, records, over);
  return helperIdeas(input, drafted(input));
};
const said = (some: HelperIdea[]) => some.map((o) => [o.crop.id, o.host.id, o.plants]);

describe('flowers that help a crop', () => {
  it('are offered for tomatoes in the draft, a few of them, on the same ground', () => {
    const input = inputFor(list(['tomato', { plants: 6 }]), oneBed());
    const draft = drafted(input);
    const [idea, ...others] = helperIdeas(input, draft);
    // Then what is only tradition.
    expect(said(others)).toEqual([['basil', 'tomato', 3]]);
    expect(idea).toMatchObject({ crop: { id: 'french-marigold' }, plants: 2 });
    const { from, to } = placements(draft)[0]?.place ?? {};
    expect(idea?.place).toMatchObject({ bedId: 'Bed 1', from, to });
    expect(idea?.planting).toBeUndefined();
  });

  it('go in among them once they are on the list, and say why', () => {
    const items = list(['tomato', { plants: 6 }], ['french-marigold', { plants: 2 }]);
    const draft = drafted(inputFor(items, plot()));
    const flowers = placements(draft).find(({ crop }) => crop.id === 'french-marigold');
    expect(flowers?.among).toMatchObject({ itemId: 'tomato' });
    expect(flowers?.sowings[0]?.fit.count).toBe(2);
    expect(flowers?.pros[0]).toEqual({
      kind: 'text',
      text: 'Their smell may help to keep whitefly and aphids away',
    });
    expect(ideas(items, plot())).toEqual([]);
  });

  it('are offered for tomatoes that are planned already, as a planting', () => {
    const tomatoes = planned('tomato', 'Bed 1', '2027-03-20', { plantCount: 9 });
    const [idea] = ideas([], oneBed([tomatoes]));
    expect(idea).toMatchObject({ plants: 3, planting: { hostId: tomatoes.id, plantCount: 3 } });
    const goesIn = idea?.planting?.plan.plantOut?.from ?? '';
    expect(goesIn >= (tomatoes.plan.plantOut?.from ?? 'x')).toBe(true);
  });

  it.each([{}, { plantOut: '2024-09-01' }])(
    'are borage for strawberries, in a bed that is kept for them, planted %o',
    (actual) => {
      const berries = planting('strawberry', 'Bed 1', { methodId: 'autumn-plants', actual });
      const [idea] = ideas([], oneBed([berries], { use: 'perennial' }));
      expect(idea).toMatchObject({ crop: { id: 'borage' }, host: { id: 'strawberry' } });
      const { firstHarvest, plantOut } = idea?.planting?.plan ?? {};
      // In flower with them.
      expect(plantOut?.from.slice(0, 7)).toMatch(/2027-0[45]/);
      expect((firstHarvest?.from ?? '') < '2027-06-01').toBe(true);
      expect(idea?.planting?.plantCount).toBe(idea?.plants);
    },
  );

  it('are not offered twice, or too late', () => {
    const tomatoes = planned('tomato', 'Bed 1', '2027-03-20');
    const flowers = planned('french-marigold', 'Bed 1', '2027-03-20', { hostId: tomatoes.id });
    expect(ideas([], oneBed([tomatoes, flowers]))).toEqual([]);
    const grown = { ...tomatoes, actual: { sowIndoors: '2027-03-20', plantOut: '2027-06-01' } };
    expect(ideas([], oneBed([grown]), { today: '2027-09-20' })).toEqual([]);
    expect(said(ideas(list('carrot', 'winter-cabbage')))).toEqual([]);
  });
});

describe('flowers that help, as the year goes on', () => {
  const berries = planting('strawberry', 'Bed 1', { actual: { plantOut: '2024-09-01' } });

  it('are not promised to strawberries that have flowered by then', () => {
    const on = (today: string) => said(ideas([], oneBed([berries]), { today })).length;
    expect(['2026-12-25', '2027-03-20'].map(on)).toEqual([1, 1]);
    expect(['2027-05-10', '2027-05-25', '2027-06-10', '2027-07-05'].map(on)).toEqual([0, 0, 0, 0]);
  });

  it('are not offered once the whitefly has had weeks to settle in', () => {
    const actual = { sowIndoors: '2027-03-01', plantOut: '2027-05-01' };
    const tomatoes = planned('tomato-greenhouse', 'Bed 1', '2027-03-01', { actual });
    const on = (today: string) =>
      ideas([], oneBed([tomatoes], { cover: 'greenhouse' }), { today }).length;
    expect(on('2027-05-02')).toBe(1);
    expect(on('2027-06-20')).toBe(0);
  });

  it('promise nothing from the list either, when they come too late', () => {
    const said = (item: string, host: Planting, today: string) => {
      const draft = drafted(inputFor(list(item), plot({ plantings: [host] }), { today }));
      const flowers = placements(draft).find(({ crop }) => crop.id === item);
      return flowers?.pros.some(({ kind }) => kind === 'text');
    };
    expect(said('borage', berries, '2027-03-01')).toBe(true);
    expect(said('borage', berries, '2027-05-10')).toBe(false);
    expect(said('borage', berries, '2027-06-10')).toBe(false);
    const actual = { sowIndoors: '2027-03-20', plantOut: '2027-05-15' };
    const tomatoes = planned('tomato', 'Bed 1', '2027-03-20', { actual });
    expect(said('french-marigold', tomatoes, '2027-05-16')).toBe(true);
    expect(said('french-marigold', tomatoes, '2027-06-28')).toBe(false);
  });

  it('are offered again although nobody noted that those of last year are gone', () => {
    const old = planned('french-marigold', 'Bed 1', '2026-03-20', {
      seasonYear: 2026,
      plan: { clear: { from: '2026-10-01', to: '2026-10-22' } },
      actual: { plantOut: '2026-06-01' },
    });
    expect(said(ideas(list('tomato'), oneBed([old])))[0]).toEqual(['french-marigold', 'tomato', 2]);
  });

  it('are not offered to whoever left them out', () => {
    const items = list('tomato', ['french-marigold', { leftOut: 2027 }]);
    expect(ideas(items).map(({ crop }) => crop.id)).toEqual(['basil']);
  });

  it.each([{}, { plants: 1 }, { plants: 3 }, { plants: 8 }])(
    'stay with their crop on a real plot, whatever another bed has to offer: %o',
    (over) => {
      for (const records of [plot(), starterPlot()]) {
        const items = list('tomato', ['french-marigold', over]);
        for (const options of [undefined, { isAnother: true }]) {
          const all = placements(
            drafted(inputFor(proposed(inputFor(items, records)), records), options),
          );
          const flowers = all.find(({ crop }) => crop.id === 'french-marigold');
          expect(flowers?.among?.crop.id).toBe('tomato');
          // A few of them, unless somebody wants more.
          const count = flowers?.sowings[0]?.fit.count;
          expect(count).toBe(over.plants ?? 2);
          expect(flowers?.asked).toBe(count);
        }
      }
    },
  );
});

describe('what gardeners do by tradition', () => {
  const pairs = [
    ['tomato', 'basil'],
    ['runner-bean', 'nasturtium'],
    ['climbing-french-bean', 'nasturtium'],
    ['courgette', 'calendula'],
    ['broad-bean', 'borage'],
  ] as const;

  it.each(pairs)('offers %s a few of %s, and says that it is not proven', (host, guest) => {
    const idea = ideas(list(host)).find(({ crop }) => crop.id === guest);
    expect(idea).toMatchObject({ host: { id: host }, isTradition: true });
    expect(idea?.why).toMatch(/^Traditionally .*not proven/);
    expect(idea?.plants).toBeLessThanOrEqual(4);
  });

  it.each(pairs)('puts them together when both are listed: %s and %s', (host, guest) => {
    const found = placements(drafted(inputFor(list(host, guest), plot())));
    const there = found.find(({ crop }) => crop.id === guest);
    expect(there?.among?.crop.id).toBe(host);
    expect(there?.pros[0]).toMatchObject({ text: expect.stringMatching(/not proven/) });
  });

  it('comes after what is known to help, whichever bed is first', () => {
    const berries = planting('strawberry', 'Bed 2', { actual: { plantOut: '2024-09-01' } });
    const beans = planned('broad-bean', 'Bed 1', '2027-03-01');
    const records = plot({
      beds: [testBed('Bed 1'), testBed('Bed 2')],
      plantings: [beans, berries],
    });
    expect(ideas([], records).map(({ isTradition }) => isTradition)).toEqual([false, true]);
  });

  it('makes way for what is known to help, on the list and as an offer', () => {
    const amongTomatoes = (items: GrowItem[]) =>
      placements(drafted(inputFor(items, plot())))
        .filter(({ among }) => among?.crop.id === 'tomato')
        .map(({ crop }) => crop.id);
    expect(amongTomatoes(list('tomato', 'basil', 'french-marigold'))).toEqual(['french-marigold']);
    expect(amongTomatoes(list('tomato', 'basil'))).toEqual(['basil']);
    expect(said(ideas(list('tomato', ['basil', { plants: 3 }]), plot()))).toEqual([
      ['french-marigold', 'tomato', 2],
    ]);
  });

  it('leaves the room by planted tomatoes to what is known to help', () => {
    const tomatoes = planned('tomato', 'Bed 1', '2027-03-20', { plantCount: 9 });
    const input = inputFor(list('basil'), plot({ plantings: [tomatoes] }));
    const draft = drafted(input);
    expect(placements(draft)[0]?.among).toBeNull();
    expect(helperIdeas(input, draft)[0]?.crop.id).toBe('french-marigold');
  });

  it('leaves many flowers on ground of their own', () => {
    const items = list('courgette', ['calendula', { amount: 'some' }]);
    const all = placements(drafted(inputFor(items, plot())));
    expect(all.find(({ crop }) => crop.id === 'calendula')?.among).toBeNull();
  });

  it('is not offered where the next crop needs the ground before the flowers are over', () => {
    const items = list(
      ...['onion-sets', 'kale', 'carrot', 'courgette', 'broad-bean', 'leek', 'calendula'],
    );
    expect(ideas(items, plot()).map(({ host }) => host.id)).not.toContain('broad-bean');
    expect(ideas(list('broad-bean'), plot()).map(({ host }) => host.id)).toEqual(['broad-bean']);
  });

  it('leaves basil that is listed as much as a kitchen wants', () => {
    const alone = placements(drafted(inputFor(list('basil'), plot())))[0]?.sowings[0]?.fit.count;
    const both = placements(drafted(inputFor(list('tomato', 'basil'), plot())));
    const basil = both.find(({ crop }) => crop.id === 'basil');
    expect(basil?.sowings[0]?.fit.count).toBe(alone);
  });
});

describe('good neighbours', () => {
  it('share a bed, and the carrots say why', () => {
    const draft = drafted(
      inputFor(list('carrot', 'onion', 'winter-cabbage', 'potato-maincrop'), plot()),
    );
    const bedOf = (id: string) => placements(draft).find(({ item }) => item.id === id);
    expect(bedOf('carrot')?.bed.id).toBe(bedOf('onion')?.bed.id);
    const words = [...(bedOf('carrot')?.pros ?? []), ...(bedOf('onion')?.pros ?? [])];
    expect(words).toContainEqual(
      expect.objectContaining({ text: expect.stringContaining('carrot fly') }),
    );
  });
});
