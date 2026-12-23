/**
 * Cane fruit: raspberries, blackberries, loganberries, tayberries. A stool of several upright
 * canes, each seen from above as a whorl of leaves round its tip, so the plant is a loose cluster
 * of small rosettes. Berries in the crop's colour at the last stage.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'cane-fruit',
  name: 'Cane fruit',
  examples: 'Raspberry, blackberry, loganberry, tayberry',
  accent: 'rhubarb',
  typicalCm: 60,
  rowCm: 45,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('whip');

    const reach = [0, 17, 30, 46, 46][stage] ?? 46;
    const count = [0, 1, 3, b.by(4, 4, 5), 4][stage] ?? 4;
    const canes = b.spread(count, 12).map((angle) => {
      const [x, y] = count === 1 ? [0, 0] : polar(0, 0, angle, reach * rand.range(0.46, 0.56));
      return { angle, x, y, size: reach * rand.range(0.4, 0.48), turn: rand.range(0, 360) };
    });
    const whorl = (c: (typeof canes)[number]) => [0, 90, 180, 270].map((q) => c.turn + q);

    if (stage === 1) b.shadow(8, 0.3);
    else b.shadow(reach * 0.78, 0.6);
    b.fill('leafDeep', (p) => {
      for (const c of canes) {
        if (!b.lit(c.angle)) for (const a of whorl(c)) p.spoon(c.x, c.y, a, c.size, c.size * 0.52);
      }
    });
    b.fill('leafBright', (p) => {
      for (const c of canes) {
        if (b.lit(c.angle)) for (const a of whorl(c)) p.spoon(c.x, c.y, a, c.size, c.size * 0.52);
      }
    });
    if (stage === 4) {
      // A cluster of fruit at the tip of each cane, ringed in cream to read in any colour.
      b.stroke('cream', b.by('heavy', 'bold', 'bold'), (p) => {
        for (const c of canes) p.dot(c.x, c.y);
      });
      b.stroke('accent', b.by('bold', 'mid', 'mid'), (p) => {
        for (const c of canes) p.dot(c.x, c.y);
      });
      return;
    }
    b.stroke('woodLight', b.w('light'), (p) => {
      for (const c of canes) p.dot(c.x, c.y);
    });
  },
});
