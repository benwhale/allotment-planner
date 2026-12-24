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

  it('is the name itself when that is free', () => {
    expect(nextName('Bed 1', ['Rhubarb bed'])).toBe('Bed 1');
    expect(nextName('Shed', ['Watershed'])).toBe('Shed');
  });
});

describe('the name of something that became something else', () => {
  it('says what it is now', () => {
    expect(renamedAs('Hedge', 'Hedge', 'Tree stump')).toBe('Tree stump');
    expect(renamedAs('East hedge', 'Hedge', 'Fence')).toBe('East fence');
    expect(renamedAs('Hedge (south-east corner)', 'Hedge', 'Tree stump')).toBe(
      'Tree stump (south-east corner)',
    );
  });

  it('stays when it did not say what it was', () => {
    expect(renamedAs('Bark paths', 'Path', 'Grass')).toBe('Bark paths');
    expect(renamedAs('Behind the shed', 'Path', 'Grass')).toBe('Behind the shed');
  });
});
