/**
 * What a bed can be covered with: an open hatch in the plate colour, laid over the crop so that
 * the crop still shows (docs/02-design.md §5.2). Each kind of cover has a hatch of its own.
 */
import { defineTexture } from './tile';

/**
 * Horticultural fleece: short slanting stitches. Level dashes would run along the rows of a crop
 * and read as a planting that is not there yet.
 */
export const fleece = defineTexture({
  key: 'fleece',
  name: 'Fleece',
  base: 'soil',
  sizeCm: 96,
  paint(t) {
    t.marks('plate', 'fine', t.places(8, 1, 0), 5, (p, at) => {
      p.line(at.x - 2.5, at.y + 2.5, at.x + 2.5, at.y - 2.5);
    });
  },
});

/** Insect mesh or netting: a net of diamonds. */
export const mesh = defineTexture({
  key: 'mesh',
  name: 'Mesh',
  base: 'soil',
  sizeCm: 96,
  paint(t) {
    t.ruled('plate', 'hair', 11, 45);
    t.ruled('plate', 'hair', 11, 135);
  },
});

/** Glass or clear plastic, as a cloche, a frame or a tunnel has: pairs of slanting glints. */
export const glass = defineTexture({
  key: 'glass',
  name: 'Glass',
  base: 'soil',
  sizeCm: 120,
  paint(t) {
    t.marks('plate', 'fine', t.places(2, 1, 0.1), 16, (p, at) => {
      p.line(at.x - 9, at.y + 9, at.x + 9, at.y - 9);
      p.line(at.x - 1, at.y + 12, at.x + 9, at.y + 2);
    });
  },
});
