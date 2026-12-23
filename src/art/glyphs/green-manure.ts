/**
 * Green manures: phacelia, mustard, clover, field beans, grazing rye. Sown broadcast, so this is a
 * patch, not a plant: a scatter of seedlings that thickens to a carpet and then flowers in the
 * crop's colour, which is when it is dug in.
 *
 * The patch is round with a soft, uneven edge and its marks follow a sunflower's spiral, which
 * has no rows or columns. So patches that overlap, or differ a little in size, never line up into
 * stripes or show as tiles. A whole bed sown broadcast is better drawn as one texture across the
 * sown area; this glyph is for lists, icons and a patch on its own.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'green-manure',
  name: 'Green manure',
  examples: 'Phacelia, mustard, crimson clover, grazing rye',
  accent: 'blue',
  typicalCm: 50,
  rowCm: 0,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    /**
     * Places spread evenly over a disc, as seeds sit in a sunflower's head. The outermost sits
     * exactly on its ring, so the edge of the patch is known and each stage can be given a wider
     * one than the last: a patch never shrinks as it grows.
     */
    const scatter = (count: number, radius: number) =>
      Array.from({ length: count }, (_, i) => {
        const nudge = i === count - 1 ? 1 : rand.range(0.92, 1.06);
        const [x, y] = polar(
          0,
          0,
          b.turn + i * 137.5 + rand.around(0, 12),
          radius * Math.sqrt((i + 0.5) / count) * nudge,
        );
        return { x, y, turn: rand.range(0, 360), i };
      });

    if (stage === 0) {
      b.stroke('strawLight', b.w('fine'), (p) => {
        for (const s of scatter(7, 31)) p.dot(s.x, s.y);
      });
      return;
    }
    if (stage === 1) {
      b.stroke('leafBright', b.w('light'), (p) => {
        for (const s of scatter(8, 33)) p.ray(s.x, s.y, s.turn, 3.5);
      });
      return;
    }

    const flowering = stage === 4;
    const marks = scatter(stage === 2 ? 10 : flowering ? 13 : 12, stage === 2 ? 37 : 41);
    // Every other place carries a flower at the last stage. The rest are leaf, lit and unlit
    // turn about.
    const flowers = flowering ? marks.filter((mark) => mark.i % 2 === 1) : [];
    const leaves = marks.filter((mark) => !flowers.includes(mark));
    const pale = (mark: (typeof marks)[number]) =>
      flowering ? mark.i % 4 === 0 : mark.i % 2 === 1;
    const dab = b.w(stage === 2 ? 'mid' : 'bold');
    const length = stage === 2 ? 5.5 : 8;

    // The carpet lies on the ground, so where patches overlap they join into one.
    if (stage >= 3) b.ground('leafDeep', (p) => p.blob(0, 0, 49, 8, 0.08, rand, b.turn));
    b.stroke('leaf', dab, (p) => {
      for (const s of leaves) if (!pale(s)) p.ray(s.x, s.y, s.turn, length);
    });
    b.stroke(stage === 3 ? 'leafBright' : 'leafLime', dab, (p) => {
      for (const s of leaves) if (pale(s)) p.ray(s.x, s.y, s.turn, length);
    });
    if (flowering) {
      b.stroke('accent', b.w('bold'), (p) => {
        for (const s of flowers) p.dot(s.x, s.y);
      });
    }
  },
});
