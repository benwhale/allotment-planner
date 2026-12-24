/**
 * What a bed can be mulched with. The soil's tone stays, because it says how much water the bed
 * has, and the mulch is the marks strewn over it.
 */
import { defineTexture } from './tile';

/** A dressing of compost: an even, fine stipple, dark with paler crumbs. */
export const mulchCompost = defineTexture({
  key: 'mulchCompost',
  name: 'Compost mulch',
  base: 'soil',
  sizeCm: 120,
  paint(t) {
    t.dots('earthDeep', 'light', 8, 0.9);
    t.dots('earthLight', 'fine', 8, 0.7);
  },
});

/** Straw: long thin dashes lying every way. */
export const mulchStraw = defineTexture({
  key: 'mulchStraw',
  name: 'Straw mulch',
  base: 'soil',
  sizeCm: 120,
  paint(t) {
    t.dashes('straw', 'fine', 6, [10, 18]);
    t.dashes('strawLight', 'hair', 5, [9, 16], 0.8);
  },
});

/** Chipped wood on a bed: short fat chips, as on a path but with the soil showing. */
export const mulchWoodchip = defineTexture({
  key: 'mulchWoodchip',
  name: 'Woodchip mulch',
  base: 'soil',
  sizeCm: 120,
  paint(t) {
    t.dashes('woodDeep', 'light', 5, [3, 6], 0.7);
    t.dashes('woodchip', 'light', 6, [4, 7]);
  },
});

/** Woven weed-control fabric: a close square weave, with the pale marker lines woven into it. */
export const membrane = defineTexture({
  key: 'membrane',
  name: 'Membrane',
  base: 'soil',
  sizeCm: 80,
  paint(t) {
    t.ruled('pitch', 'fine', 8, 0);
    t.ruled('pitch', 'fine', 8, 90);
    t.ruled('stoneDeep', 'hair', 40, 90);
  },
});
