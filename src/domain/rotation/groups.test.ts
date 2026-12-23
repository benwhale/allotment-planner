import { describe, expect, it } from 'vitest';
import { RotationGroupSchema } from '../types';
import { countsAs, cropsOf, greenManureCountsAs, rotationGroups } from '.';

describe('rotation groups', () => {
  it('uses the letters in docs/02-design.md §5.1', () => {
    const letters = RotationGroupSchema.options.map((g) => `${g} ${rotationGroups[g].letter}`);
    expect(letters).toEqual([
      'brassica B',
      'legume L',
      'allium A',
      'solanaceae S',
      'umbellifer R',
      'chenopod O',
      'cucurbit C',
      'flexible F',
      'perennial P',
      'green-manure G',
    ]);
  });

  it('names groups and families inside a sentence', () => {
    expect(cropsOf('solanaceae')).toBe('the potato family');
    expect(cropsOf('asteraceae')).toBe('the lettuce family');
    expect(cropsOf('something-new')).toBe('something-new');
  });

  it('counts a green manure as the vegetables it shares diseases with', () => {
    const counts = (family: Parameters<typeof countsAs>[0]['family']) =>
      countsAs({ rotationGroup: 'green-manure', family });
    expect(counts('brassicaceae')).toBe('brassica');
    expect(counts('fabaceae')).toBe('legume');
    expect(counts('boraginaceae')).toBe('green-manure');
    expect(countsAs({ rotationGroup: 'flexible', family: 'solanaceae' })).toBe('flexible');
  });

  it.each([
    ['Mustard', 'brassica'],
    ['crimson clover', 'legume'],
    ['winter tares', 'legume'],
    ['Field beans', 'legume'],
    ['Winter beans', 'legume'],
    ['Lucerne', 'legume'],
    ['Alfalfa', 'legume'],
    ['Oil radish', 'brassica'],
    ['Daikon radish', 'brassica'],
    ['rapeseed', 'brassica'],
    ['Clover and mustard mix', 'brassica'],
    ['Phacelia', 'green-manure'],
    ['Grazing rye', 'green-manure'],
    [undefined, 'green-manure'],
  ])('reads %s in the ledger as %s', (material, group) => {
    expect(greenManureCountsAs(material).group).toBe(group);
  });
});
