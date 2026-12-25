import { describe, expect, it } from 'vitest';
import { nextName } from './names';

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
