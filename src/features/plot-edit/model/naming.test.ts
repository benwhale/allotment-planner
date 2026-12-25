import { describe, expect, it } from 'vitest';
import { nextName, renamedAs } from './naming';

describe('the next name', () => {
  it('counts on from the highest number there is', () => {
    expect(nextName('Bed 1', ['Bed 2', 'Bed 10', 'Bed 9', 'Rhubarb bed'])).toBe('Bed 11');
    expect(nextName('Bed 5', ['Bed 5', 'bed 6'])).toBe('Bed 7');
  });

  it('numbers the second of something that had no number', () => {
    expect(nextName('Shed', ['Shed'])).toBe('Shed 2');
    expect(nextName('Shed', ['Shed', 'Shed 2'])).toBe('Shed 3');
    expect(nextName('Rhubarb bed', ['Rhubarb bed', 'Bed 1'])).toBe('Rhubarb bed 2');
  });

  it('follows the way in which the others are written', () => {
    expect(nextName('B1', ['B1', 'B2', 'b3'])).toBe('B4');
    expect(nextName('3', ['1', '2', '3'])).toBe('4');
    expect(nextName('Row 2a', ['Row 2a'])).toBe('Row 2a 2');
  });

  it('is the name itself when that is free', () => {
    expect(nextName('Bed 1', ['Rhubarb bed'])).toBe('Bed 1');
    expect(nextName('Shed', ['Watershed'])).toBe('Shed');
  });
});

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
