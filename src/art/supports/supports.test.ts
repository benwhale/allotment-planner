import { describe, expect, it } from 'vitest';
import { fitPlants, spacingOf, supportPieces } from '../../domain/spacing';
import { SupportSchema } from '../../domain/types';
import { commandCount } from '../core/art';
import { DASH, isPaint } from '../style';
import { drawSupport, type SupportForm, type SupportKind } from './index';

const kinds = SupportSchema.options.filter(
  (kind): kind is SupportKind => kind !== 'none' && kind !== 'existing',
);
const crop = {
  spacing: { inRowCm: 20, betweenRowCm: 55 },
  height: { cm: 240, needsSupport: true },
};
const bed = { type: 'rect', x: 0, y: 0, w: 300, h: 120 } as const;
const formOf = (support: SupportKind) =>
  supportPieces(support, fitPlants(bed, spacingOf(crop, { support }), 'rows'))[0] as SupportForm;

describe('supports', () => {
  it.each(kinds)('%s is lines from the shared style, few enough for a phone', (kind) => {
    const art = drawSupport(kind, formOf(kind));
    expect(art.layers.length).toBeGreaterThan(1);
    expect(commandCount(art)).toBeLessThan(900);
    for (const layer of art.layers) {
      expect(layer.fill).toBeUndefined();
      expect(isPaint(layer.stroke ?? '')).toBe(true);
      expect(layer.d).not.toMatch(/NaN|Infinity/);
    }
    expect(art).toEqual(drawSupport(kind, formOf(kind)));
  });

  it('are each a drawing of their own', () => {
    const drawn = kinds.map((kind) => JSON.stringify(drawSupport(kind, formOf(kind)).layers));
    expect(new Set(drawn).size).toBe(kinds.length);
  });

  it('turn only their shadow with the sun', () => {
    const [level, turned] = [0, 90].map(
      (turnDeg) => drawSupport('wigwam', formOf('wigwam'), { turnDeg }).layers,
    );
    expect(turned?.[0]?.d).not.toBe(level?.[0]?.d);
    expect(turned?.slice(1)).toEqual(level?.slice(1));
  });

  it('are dashes and open rings without a shadow while they are only planned', () => {
    for (const kind of kinds) {
      const { layers } = drawSupport(kind, formOf(kind), { isPlanned: true });
      expect(layers.length).toBeGreaterThan(1);
      for (const { d, dash, stroke } of layers) {
        expect(stroke).not.toBe('shadow');
        // A dot has no length for a dash, and would be next to nothing.
        expect(d).not.toContain('h0.1');
        if (dash) expect(dash).toBe(DASH.stitch);
      }
    }
  });

  it('cage the most plants that a bed can have', () => {
    const feet = Array.from({ length: 2000 }, (_, i) => ({ x: (i % 200) * 5, y: i / 20 }));
    const { layers } = drawSupport('cage', { feet, lengthCm: 1000, widthCm: 100 });
    expect(layers).toHaveLength(2);
  });
});
