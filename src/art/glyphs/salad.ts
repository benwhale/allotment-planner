/**
 * Salads: lettuce, endive, rocket, oriental leaves. A frilly rosette in rings, the outer leaves in
 * the crop's colour and paler towards the heart. Bolting shows as a tight, tall centre that
 * throws a long shadow.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'salad',
  name: 'Salad',
  examples: 'Lettuce, rocket, endive, mizuna',
  accent: 'leaf',
  typicalCm: 27,
  rowCm: 22,
  lastStage: 'over',
  picked: 3,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');

    if (stage === 1) {
      b.shadow(7);
      b.fill('leafLime', (p) => {
        p.spoon(0, 0, b.turn, 13, 9);
        p.spoon(0, 0, b.turn + 180, 13, 9);
      });
      return;
    }
    if (stage === 2) {
      b.shadow(22);
      b.fill('accent', (p) => p.frill(0, 0, 29, 21, 7, b.turn, rand));
      b.fill('leafLime', (p) => p.frill(0, 0, 17, 11, 5, b.turn + 30, rand));
      b.fill('leafPale', (p) => p.circle(0, 0, 5));
      return;
    }

    if (stage === 4) {
      // Bolted: loose yellowing skirt, and a spire of small leaves running up to flower.
      b.shadow(30, 0.9);
      b.fill('oliveDeep', (p) => p.frill(0, 0, 42, 30, 9, b.turn, rand));
      b.fill('accent', (p) => p.frill(0, 0, 30, 20, 7, b.turn + 20, rand));
      b.fill('leafLime', (p) => {
        for (const a of b.spread(5, 8)) p.blade(0, 0, a, 19, 6);
      });
      b.stroke('yellow', b.w('light'), (p) => {
        for (const a of b.spread(3, 30, 60)) p.dot(...polar(0, 0, a, 3));
      });
      return;
    }

    b.shadow(40);
    b.fill('accent', (p) => p.frill(0, 0, 47, 37, b.by(9, 10, 11), b.turn, rand));
    b.fill('leafBright', (p) => p.frill(0, 0, 35, 26, 8, b.turn + 17, rand));
    b.fill('leafLime', (p) => p.frill(0, 0, 23, 16, 6, b.turn + 40, rand));
    b.fill('leafPale', (p) => p.frill(0, 0, 11, 7, 4, b.turn + 5, rand));
  },
});
