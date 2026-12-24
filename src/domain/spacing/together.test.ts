import { describe, expect, it } from 'vitest';
import type { Rect } from '../types';
import { growTogether } from './together';

const strip = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });
const corn = { id: 'corn', bedId: 'b', region: strip(0, 200) };
const beans = { ...corn, id: 'beans', hostId: 'corn' };
const squash = { ...corn, id: 'squash', hostId: 'corn' };

describe('growTogether', () => {
  it('links a crop to its host, and to the others among it', () => {
    expect(growTogether(corn, beans)).toBe(true);
    expect(growTogether(squash, corn)).toBe(true);
    // Also once the host is gone: nothing here asks for it.
    expect(growTogether(beans, squash)).toBe(true);
  });

  it('is not about crops that only stand on the same ground, or about one and the same', () => {
    expect(growTogether(corn, { ...corn, id: 'lettuce' })).toBe(false);
    expect(growTogether(corn, { ...beans, hostId: 'leeks' })).toBe(false);
    expect(growTogether(corn, corn)).toBe(false);
  });

  it('ends when one of them moves without the other', () => {
    expect(growTogether({ ...corn, bedId: 'another' }, beans)).toBe(false);
    expect(growTogether({ ...corn, region: strip(200, 100) }, beans)).toBe(false);
  });

  it('holds while they share at least half of the ground of the smaller one', () => {
    expect(growTogether(corn, { ...beans, region: strip(50, 80) })).toBe(true);
    expect(growTogether(corn, { ...beans, region: strip(150, 80) })).toBe(true);
    expect(growTogether(corn, { ...beans, region: strip(170, 80) })).toBe(false);
    const { region: _, ...everywhere } = corn;
    expect(growTogether(everywhere, beans)).toBe(true);
  });

  it('copes with a host that an undo has given a host of its own', () => {
    // The beans were taken off the sweetcorn, squash went in among them, and that first step was undone.
    const amongBeans = { ...squash, hostId: 'beans' };
    expect(growTogether(amongBeans, beans)).toBe(true);
    expect(growTogether(beans, corn)).toBe(true);
    expect(growTogether(amongBeans, corn)).toBe(false);
  });

  it('keeps together what has no bed yet', () => {
    const pots = { id: 'corn', bedId: null };
    expect(growTogether(pots, { id: 'beans', hostId: 'corn', bedId: null })).toBe(true);
    expect(growTogether(pots, beans)).toBe(false);
  });
});
