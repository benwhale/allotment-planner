import { describe, expect, it } from 'vitest';
import { renamedAs } from './naming';

describe('the name of something that became something else', () => {
  it('says what it is now', () => {
    expect(renamedAs('Hedge', ['Hedge'], 'Tree stump')).toBe('Tree stump');
    expect(renamedAs('East hedge', ['Hedge'], 'Fence')).toBe('East fence');
    expect(renamedAs('Hedge (south-east corner)', ['Hedge'], 'Tree stump')).toBe(
      'Tree stump (south-east corner)',
    );
  });

  it('knows a tree by any of its words, also when there are two', () => {
    const trees = ['tree', 'Apple', 'cooking apple', 'Plum', 'plums', 'gage', 'Pear'];
    expect(renamedAs('Plum/gage tree', trees, 'Pear tree')).toBe('Pear tree');
    expect(renamedAs('Plum/gage tree 2', trees, 'Tree')).toBe('Tree 2');
    expect(renamedAs('Old cooking apple', trees, 'Pear tree')).toBe('Old pear tree');
    expect(renamedAs('Tree by the pear', trees, 'Plum tree')).toBe('Plum tree by the pear');
    expect(renamedAs('Orange tree', trees, 'Tree')).toBe('Orange tree');
  });

  it('takes a word for what it is, whatever signs are in it', () => {
    expect(renamedAs('Plum (gage)', ['Plum (gage)'], 'Pear tree')).toBe('Pear tree');
    expect(renamedAs('Plum (', ['Plum ('], 'Pear tree')).toBe('Pear tree');
    expect(renamedAs('Cherry-plum tree', ['tree', 'Plum', 'Cherry-plum'], 'Fig tree')).toBe(
      'Fig tree',
    );
    expect(renamedAs('Plum', ['Pl.m', 'P*'], 'Pear tree')).toBe('Plum');
  });

  it('stays when it did not say what it was', () => {
    expect(renamedAs('Bark paths', ['Path'], 'Grass')).toBe('Bark paths');
    expect(renamedAs('Behind the shed', ['Path'], 'Grass')).toBe('Behind the shed');
  });
});
