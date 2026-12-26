import { describe, expect, it } from 'vitest';
import { asName, builtInCatalogue, builtInCrops, searchCrops, varietyIn } from '..';
import { normalise } from './search';

const find = (query: string) => searchCrops(builtInCrops, query).map((m) => m.crop.id);

describe('crop search', () => {
  it('finds crops by any name people use', () => {
    expect(find('courgette')[0]).toBe('courgette');
    expect(find('zucchini')[0]).toBe('courgette');
    expect(find('corn on the cob')[0]).toBe('sweetcorn');
    expect(find('PSB')[0]).toBe('purple-sprouting-broccoli');
    expect(find('greengage')[0]).toBe('plum');
    expect(find('tenderstem')[0]).toBe('summer-sprouting-broccoli');
    expect(find('tenderette')[0]).toBe('summer-sprouting-broccoli');
  });

  it('ignores case, plurals, accents and punctuation', () => {
    expect(find('  Tomatoes ')[0]).toBe('tomato');
    expect(find('strawberries')[0]).toBe('strawberry');
    expect(find('purple-sprouting broccoli')[0]).toBe('purple-sprouting-broccoli');
    expect(normalise("Lobjoit's Crème")).toBe('lobjoits creme');
  });

  it('matches part of a word and words in any order', () => {
    expect(find('pars').slice(0, 2).sort()).toEqual(['parsley', 'parsnip']);
    expect(find('bean broad')[0]).toBe('broad-bean');
    expect(find('beans')).toEqual(expect.arrayContaining(['broad-bean', 'runner-bean']));
    expect(find('lettuce').slice(0, 2).sort()).toEqual(['lettuce-hearting', 'lettuce-loose-leaf']);
  });

  it('finds a variety and says which one', () => {
    const [first] = searchCrops(builtInCrops, 'musselburgh');
    expect(first?.crop.id).toBe('leek');
    expect(first?.variety?.name).toBe('Musselburgh');
    expect(searchCrops(builtInCrops, 'gardeners delight')[0]?.variety?.id).toBe(
      'gardeners-delight',
    );
  });

  it('finds a crop and its variety typed together, in either order', () => {
    const best = (query: string) => {
      const [first] = searchCrops(builtInCrops, query);
      return [first?.crop.id, first?.variety?.name];
    };
    expect(best('victoria plum')).toEqual(['plum', 'Victoria']);
    expect(best('rhubarb victoria')).toEqual(['rhubarb', 'Victoria']);
    expect(best('bramley apple')).toEqual(['apple', "Bramley's Seedling"]);
    expect(best('little gem lettuce')).toEqual(['lettuce-hearting', 'Little Gem']);
    expect(best('musselburgh leeks')).toEqual(['leek', 'Musselburgh']);
    expect(best('muselburgh leek')).toEqual(['leek', 'Musselburgh']); // one slip
    const typing = searchCrops(builtInCrops, 'red f').map((m) => m.variety?.name);
    expect(typing.slice(0, 3).sort()).toEqual(['Red Falstaff', 'Red Fire', 'Red Frills']);
    expect(best('scarlet e')).toEqual(['runner-bean', 'Scarlet Emperor']);
  });

  it('does not mind where the spaces are', () => {
    expect(find('runnerbean')).toEqual(['runner-bean']);
    expect(find('runnerbeans')).toEqual(['runner-bean']);
    expect(find('beet root')[0]).toBe('beetroot');
    expect(find('sweet corn')[0]).toBe('sweetcorn');
  });

  it('ignores words about how it is sold, and finds the crop of an unknown variety', () => {
    expect(find('apple tree')[0]).toBe('apple');
    expect(find('broad bean seeds')[0]).toBe('broad-bean');
    expect(searchCrops(builtInCrops, 'gladiator f1 parsnip seeds')[0]?.variety?.id).toBe(
      'gladiator',
    );
    expect(searchCrops(builtInCrops, 'bill and bens broad bean')).toEqual([
      { crop: builtInCrops.find((c) => c.id === 'broad-bean') },
    ]);
  });

  it("puts a crop's own name above other matches", () => {
    // 'Victoria' names several varieties, and 'pea' starts 'Pearl', a parsnip.
    expect(find('victoria')).toEqual(expect.arrayContaining(['plum', 'rhubarb']));
    expect(find('pea')[0]).toBe('pea');
    expect(find('apple')[0]).toBe('apple');
    expect(searchCrops(builtInCrops, 'apple')[0]?.variety).toBeUndefined();
  });

  it('forgives spelling slips only when nothing matches', () => {
    expect(find('brocolli')[0]).toBe('purple-sprouting-broccoli');
    expect(find('courgete')[0]).toBe('courgette');
    expect(find('rubharb')[0]).toBe('rhubarb');
    expect(find('xyzzy')).toEqual([]);
    expect(find('leak')[0]).toBe('leek');
    expect(find('zzz')).toEqual([]); // too short to guess at
    expect(find('sweet potato')).not.toContain('tomato'); // 'potato' is spelled correctly
  });

  it('does not take a short word for the start of an unrelated one', () => {
    expect(find('mint')).toEqual(['mint']);
    expect(find('pepper').slice(0, 2).sort()).toEqual(['chilli', 'sweet-pepper']);
    expect(find('corn')[0]).toBe('sweetcorn');
    expect(find('rosemarry')).toEqual(['rosemary']); // a slip part way through is still found
    expect(find('tyme')).toEqual(['thyme']);
  });

  it('returns everything for an empty search', () => {
    expect(find(' ')).toHaveLength(builtInCrops.length);
  });
});

describe('a variety that the library does not know', () => {
  const nameIn = (query: string, cropId: string) => {
    const crop = builtInCatalogue.crop(cropId);
    if (!crop) throw new Error(`No crop "${cropId}"`);
    return varietyIn(query, crop);
  };

  it('is what was typed beside the name of its crop', () => {
    expect(nameIn('carrot purple haze', 'carrot')).toBe('Purple Haze');
    expect(nameIn('Purple Haze carrots', 'carrot')).toBe('Purple Haze');
    expect(nameIn('zucchini  Nero di Milano', 'courgette')).toBe('Nero di Milano');
    expect(nameIn('broad bean seeds De Monica', 'broad-bean')).toBe('De Monica');
  });

  it('is nothing while only the crop was typed, or part of its name', () => {
    expect(nameIn('carrots', 'carrot')).toBeUndefined();
    expect(nameIn('carr', 'carrot')).toBeUndefined();
    expect(nameIn('carrot seed', 'carrot')).toBeUndefined();
    expect(nameIn('bean', 'broad-bean')).toBeUndefined();
  });

  it('is written as on a packet, unless capitals were typed', () => {
    expect(asName('purple haze')).toBe('Purple Haze');
    expect(asName('Nero di Milano')).toBe('Nero di Milano');
  });
});
