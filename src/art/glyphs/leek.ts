/**
 * Leeks. Their strap leaves grow in one plane, so from above a leek is a flat fan either side of a
 * white shank. The shank thickens until it is the thing you see at the last stage. The crop's
 * colour is the colour of its leaves, which runs from green to blue to purple by variety.
 */
import { defineGlyph } from '../core/glyph';
import type { Pen } from '../core/pen';
import { SUN } from '../style';

export const glyph = defineGlyph({
  key: 'leek',
  name: 'Leek',
  examples: 'Leek',
  accent: 'sage',
  typicalCm: 20,
  rowCm: 15,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seed');

    if (stage === 1) {
      // A single grass-like blade bent over, like every allium seedling.
      b.stroke('shadow', b.w('light'), (p) => p.sweep(2, 2.8, b.turn, 15, 4), 'soft');
      b.stroke('leafBright', b.w('light'), (p) => p.sweep(0, 0, b.turn, 16, 4));
      return;
    }

    // Each side of the fan: leaves a little apart in angle, the middle one reaching furthest.
    const reach = [0, 0, 31, 47, 49][stage] ?? 47;
    const perSide = stage === 2 ? 2 : 3;
    const width = b.by(9.5, 8, 7) * (stage === 4 ? 1.2 : 1);
    const leaves = [0, 180].flatMap((side) =>
      Array.from({ length: perSide }, (_, i) => {
        const fan = (i - (perSide - 1) / 2) * (stage === 2 ? 34 : 30);
        return {
          angle: b.turn + side + fan + rand.around(0, 5),
          length: reach * (i === 1 || perSide === 2 ? 1 : 0.84) * rand.range(0.9, 1),
          lean: rand.around(0, 3) + fan * 0.12,
        };
      }),
    );
    const blades = (p: Pen, only: (angle: number) => boolean) => {
      for (const l of leaves) {
        if (only(l.angle)) p.blade(0, 0, l.angle, l.length, width, l.lean, 0.36);
      }
    };

    b.fill(
      'shadow',
      (p) => p.ellipse(SUN.x * 4.5, SUN.y * 4.5, reach * 0.9, reach * 0.34, b.turn),
      'soft',
    );
    b.fill('sageDeep', (p) => blades(p, (a) => !b.lit(a)));
    b.fill('accent', (p) => blades(p, b.lit));
    // The fold down the middle of each lit leaf.
    b.stroke('sageLight', b.w('hair'), (p) => {
      for (const l of leaves) {
        if (b.lit(l.angle)) p.sweep(0, 0, l.angle, l.length * 0.7, l.lean * 0.4);
      }
    });
    b.fill('cream', (p) => p.circle(0, 0, [0, 0, 4.5, 6.5, 12.5][stage] ?? 6.5));
    if (stage === 4) b.stroke('white', b.w('fine'), (p) => p.ring(0, 0, 8, 190, 270));
  },
});
