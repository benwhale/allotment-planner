import { describe, expect, it } from 'vitest';
import { RotationGroupSchema } from '../types';
import { countsAs, greenManureCountsAs, groupName, rotationGroups } from '.';

describe('rotation groups', () => {
  it('gives every group its own letter', () => {
    const letters = RotationGroupSchema.options.map((g) => rotationGroups[g].letter);
    expect(new Set(letters).size).toBe(RotationGroupSchema.options.length);
  });

  it('names groups and families', () => {
    expect(groupName('solanaceae')).toBe('Potato family');
    expect(groupName('asteraceae')).toBe('Lettuce family');
    expect(groupName('something-new')).toBe('something-new');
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
    ['Grazing rye', 'green-manure'],
    [undefined, 'green-manure'],
  ])('reads %s in the ledger as %s', (material, group) => {
    expect(greenManureCountsAs(material).group).toBe(group);
  });
});
