/**
 * Globe artichokes and cardoons. A great silver starburst of long, toothed leaves with pale ribs.
 * At the last stage the bud sits in the middle in the crop's colour, scaled like a pine cone.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'artichoke',
  name: 'Artichoke',
  examples: 'Globe artichoke, cardoon',
  accent: 'purple',
  typicalCm: 110,
  rowCm: 90,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');
    if (stage === 1) {
      b.seedLeaves('sage', 13, 7);
      b.fill('sageLight', (p) => p.blade(0, 0, b.turn + 90, 12, 5));
      return;
    }

    const reach = [0, 0, 31, 48, 48][stage] ?? 48;
    const width = b.by(13, 11.5, 10.5);
    const leaves = b.spread(stage === 2 ? 5 : 6, 9).map((angle) => ({
      angle,
      length: reach * rand.range(0.78, 1),
      lean: rand.around(0, 5),
    }));
    // The teeth of each leaf: a row of bars across its rib, a little wider than the leaf itself.
    const ribs = (p: Pen, only: (angle: number) => boolean, from: number, to: number) => {
      for (const l of leaves) {
        if (!only(l.angle)) continue;
        const [x, y] = polar(0, 0, l.angle, l.length * from);
        p.sweep(x, y, l.angle, l.length * (to - from), l.lean * 0.3);
      }
    };
    const bodies = (p: Pen, only: (angle: number) => boolean) => {
      for (const l of leaves) {
        if (only(l.angle)) p.blade(0, 0, l.angle, l.length, width, l.lean, 0.46);
      }
    };
    const shade = (angle: number) => !b.lit(angle);

    b.shadow(reach * 0.72, 0.3, 'ghost');
    b.dashed('sageDeep', 'heavy', 'lobes', (p) => ribs(p, shade, 0.22, 0.8));
    b.fill('sageDeep', (p) => bodies(p, shade));
    b.dashed('sageLight', 'heavy', 'lobes', (p) => ribs(p, b.lit, 0.22, 0.8));
    b.fill('sageLight', (p) => bodies(p, b.lit));
    if (stage < 4) b.stroke('silver', b.w('hair'), (p) => ribs(p, b.lit, 0.05, 0.82));
    if (stage === 4) {
      b.fill('accent', (p) => p.frill(0, 0, 14, 10, 6, b.turn, rand));
      b.stroke('silver', b.w('fine'), (p) => p.ring(0, 0, 6, 150, 300), 'veil');
    }
  },
});
