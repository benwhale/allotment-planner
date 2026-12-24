/**
 * Alliums: onions, shallots, garlic, spring onions. Thin, hollow leaves that arch out from one
 * point like a firework. The bulb's shoulder shows in the crop's colour as it swells, and at the
 * last stage the tops yellow and fall over, which is when they are lifted.
 */
import { defineGlyph } from '../core/glyph';
import type { Pen } from '../core/pen';

export const glyph = defineGlyph({
  key: 'allium',
  name: 'Allium',
  examples: 'Onion, shallot, garlic, spring onion',
  accent: 'orange',
  typicalCm: 15,
  rowCm: 10,
  lastStage: 'ready',
  // Spring onions are pulled green, before the tops fall.
  picked: { 'pick-over': 3 },
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('set');

    const count = [0, 2, 4, b.by(5, 6, 7), 5][stage] ?? 5;
    const reach = [0, 17, 31, 48, 43][stage] ?? 43;
    const width = b.by(7.6, 5.2, 3.8) * (stage === 1 ? 0.8 : 1);
    // A seedling is a single crook; after that the leaves go all the way round.
    const angles = stage === 1 ? [b.turn - 24, b.turn + 24] : b.spread(count, 11);
    const leaves = angles.map((angle) => ({
      angle,
      length: reach * rand.range(0.78, 1),
      // Fallen tops bend hard; growing ones arch a little.
      lean: stage === 4 ? rand.pick([-9, 9]) + rand.around(0, 2) : rand.around(0, 3.5),
    }));
    const blades = (p: Pen, only: (angle: number) => boolean) => {
      for (const l of leaves) {
        if (only(l.angle)) p.blade(0, 0, l.angle, l.length, width, l.lean, 0.32);
      }
    };

    b.stroke(
      'shadow',
      b.w('light'),
      (p) => {
        for (const l of leaves) p.sweep(2, 2.8, l.angle, l.length * 0.9, l.lean * 0.5);
      },
      'soft',
    );
    if (stage === 1) return void b.fill('leafBright', (p) => blades(p, () => true));

    const [shade, sun] =
      stage === 4 ? (['oliveDeep', 'straw'] as const) : (['sageDeep', 'sageLight'] as const);
    b.fill(shade, (p) => blades(p, (a) => !b.lit(a)));
    b.fill(sun, (p) => blades(p, b.lit));
    if (stage === 3) b.fill('accent', (p) => p.circle(0, 0, 6.5));
    if (stage === 4) {
      b.fill('accent', (p) => p.circle(0, 0, 14));
      b.stroke('white', b.w('fine'), (p) => p.ring(0, 0, 9, 185, 265), 'veil');
    }
  },
});
