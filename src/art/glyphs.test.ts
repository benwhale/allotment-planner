import { describe, expect, it } from 'vitest';
import { builtInCatalogue, builtInCrops } from '@/data/crops';
import { GlyphKeySchema } from '@/domain/types';
import { type Art, commandCount, splitArt } from './core/art';
import { COMMAND_BUDGET, STAGES, type Stage, stageName, type Weight, weightOf } from './core/glyph';
import { artMarkup } from './core/svg';
import { drawGlyph, glyphFor, glyphs, stageToDraw } from './glyphs';
import { ALPHA, ART, DASH, DEEP_TONES, isPaint, PALE_TONES, STROKE } from './style';
import { bounds, reach, segments } from './testing/path';

const keys = GlyphKeySchema.options;
const WEIGHTS: Weight[] = ['small', 'medium', 'large'];
const SEEDS = Array.from({ length: 24 }, (_, i) => i * 7919 + 1);

/** Every drawing a glyph can make at its usual size: each stage, each weight, many seeds. */
function* everyDrawing(key: (typeof keys)[number]) {
  const glyph = glyphFor(key);
  for (const stage of STAGES) {
    for (const weight of WEIGHTS) {
      for (const seed of SEEDS) {
        yield {
          stage,
          weight,
          seed,
          art: glyph.draw(stage, glyph.typicalCm, seed, undefined, weight),
        };
      }
    }
  }
}

const paints = (art: Art) => art.layers.map((l) => l.fill ?? l.stroke ?? '');
const pathData = (art: Art) => art.layers.map((l) => l.d).join('|');
/** How far the plant itself reaches, leaving out its shadow. */
const plantReach = (art: Art) =>
  Math.max(
    0,
    ...art.layers.filter((l) => (l.fill ?? l.stroke) !== 'shadow').map((l) => reach(l.d)),
  );

describe('the glyph library', () => {
  it('has exactly one glyph for every key in the data model', () => {
    expect([...glyphs.keys()].sort()).toEqual([...keys].sort());
  });

  it('refuses a key it has no drawing for', () => {
    expect(() => glyphFor('triffid' as never)).toThrow(/No glyph/);
  });

  it.each(keys)('%s describes itself for the gallery', (key) => {
    const glyph = glyphFor(key);
    expect(glyph.key).toBe(key);
    expect(glyph.name.length).toBeGreaterThan(2);
    expect(glyph.examples.length).toBeGreaterThan(2);
    expect(Object.hasOwn(ART, glyph.accent)).toBe(true);
    expect(glyph.typicalCm).toBeGreaterThan(5);
    // Plants stand no further apart in a row than they spread; 0 means sown broadcast.
    expect(glyph.rowCm).toBeGreaterThanOrEqual(0);
    expect(glyph.rowCm).toBeLessThanOrEqual(glyph.typicalCm);
    expect(['ready', 'over']).toContain(glyph.lastStage);
  });

  it('draws a crop that is being picked as it looks then', () => {
    const picked = (id: string) => {
      const crop = builtInCatalogue.crop(id);
      if (!crop) throw new Error(`No crop ${id}`);
      return stageToDraw(crop, 4);
    };
    // Fruit, roots and heads show, and an onion's tops have fallen.
    for (const id of ['tomato', 'beetroot', 'cauliflower', 'onion', 'kale']) {
      expect(picked(id), id).toBe(4);
    }
    // Cut leaf by leaf, or pulled green: neither has a beetroot's root nor an onion's dry tops.
    for (const id of ['chard', 'perpetual-spinach', 'spring-onion', 'rhubarb', 'parsley']) {
      expect(picked(id), id).toBe(3);
    }
    // Asparagus is cut as spears, before the fern opens.
    expect(picked('asparagus')).toBe(2);
  });

  it('never draws a crop as gone over while it is being picked', () => {
    expect(builtInCrops.length).toBeGreaterThan(100);
    for (const crop of builtInCrops) {
      if (glyphFor(crop.glyph).lastStage === 'over') {
        expect(stageToDraw(crop, 4), crop.name).toBeLessThan(4);
      }
      // Until then a crop is drawn at the stage it has reached.
      for (const stage of [0, 1, 2, 3] as const) expect(stageToDraw(crop, stage)).toBe(stage);
    }
  });

  it('says what the fifth stage of each plant shows', () => {
    // Leaf and stem crops are picked while they are mature, and their last stage is past it.
    const over = [...glyphs.values()].filter((g) => g.lastStage === 'over').map((g) => g.key);
    expect(over.sort()).toEqual(['asparagus', 'herb', 'rhubarb', 'salad']);
    expect(STAGES.map((stage) => stageName(stage, 'ready'))).toEqual([
      'Seed',
      'Seedling',
      'Young',
      'Mature',
      'Ready',
    ]);
    expect(stageName(3, 'over')).toBe('Mature');
    expect(stageName(4, 'over')).toBe('Gone over');
  });

  it('has only green manure sown broadcast', () => {
    const broadcast = [...glyphs.values()].filter((g) => g.rowCm === 0).map((g) => g.key);
    expect(broadcast).toEqual(['green-manure']);
  });
});

describe.each(keys)('%s', (key) => {
  const glyph = glyphFor(key);

  it('draws the same thing for the same seed', () => {
    for (const stage of STAGES) {
      expect(glyph.draw(stage, glyph.typicalCm, 12345)).toEqual(
        glyph.draw(stage, glyph.typicalCm, 12345),
      );
    }
  });

  it('varies from seed to seed, so that a row looks grown and not stamped', () => {
    for (const stage of STAGES) {
      const drawings = new Set(
        SEEDS.map((seed) => pathData(glyph.draw(stage, glyph.typicalCm, seed))),
      );
      expect(drawings.size).toBe(SEEDS.length);
    }
  });

  it('has five stages that all differ', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      const stages = STAGES.map((stage) => pathData(glyph.draw(stage, glyph.typicalCm, seed)));
      expect(new Set(stages).size).toBe(5);
    }
  });

  it('grows: from seedling to maturity each stage reaches at least as far as the one before', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      const [seedling = 0, young = 0, mature = 0] = ([1, 2, 3] as Stage[]).map((stage) =>
        plantReach(glyph.draw(stage, glyph.typicalCm, seed)),
      );
      expect(young).toBeGreaterThanOrEqual(seedling - 0.5);
      expect(mature).toBeGreaterThanOrEqual(young - 0.5);
      // A patch of green manure covers its ground from the start; a plant has to get bigger.
      if (key !== 'green-manure') expect(mature).toBeGreaterThan(seedling * 1.5);
    }
  });

  it('changes what is drawn at the last stage, not only its size', () => {
    // Cropping, flowering or bolting must be told apart from a mature plant without relying on
    // colour: something is added, taken away or reshaped.
    for (const seed of SEEDS.slice(0, 6)) {
      const mature = glyph.draw(3, glyph.typicalCm, seed);
      const last = glyph.draw(4, glyph.typicalCm, seed);
      // What is drawn, with every colour taken out: each layer's kind, weight, length and size.
      const shape = (art: Art) =>
        art.layers
          .map((l) => {
            const [left, top, right, bottom] = bounds(l.d);
            const size = `${Math.round((right - left) / 3)}x${Math.round((bottom - top) / 3)}`;
            return `${l.fill ? 'fill' : `stroke${l.width}`}:${l.commands}:${size}`;
          })
          .join(' ');
      expect(shape(last)).not.toBe(shape(mature));
    }
  });

  it('paints only with the shared palette, line weights, dashes and opacities', () => {
    const widths = new Set<number>(Object.values(STROKE));
    const alphas = new Set<number>(Object.values(ALPHA));
    const dashes = new Set<unknown>(Object.values(DASH));
    for (const { art } of everyDrawing(key)) {
      for (const layer of art.layers) {
        expect(layer.fill === undefined || isPaint(layer.fill)).toBe(true);
        expect(layer.stroke === undefined || isPaint(layer.stroke)).toBe(true);
        expect(layer.fill === undefined).not.toBe(layer.stroke === undefined);
        if (layer.stroke) expect(widths.has(layer.width ?? Number.NaN)).toBe(true);
        else expect(layer.width).toBeUndefined();
        if (layer.alpha !== undefined) expect(alphas.has(layer.alpha)).toBe(true);
        if (layer.dash !== undefined) expect(dashes.has(layer.dash)).toBe(true);
      }
    }
  });

  it(`stays under ${COMMAND_BUDGET} path commands at every stage and size`, () => {
    let most = 0;
    for (const { art } of everyDrawing(key)) {
      const counted = art.layers.reduce((sum, layer) => sum + segments(layer.d).length, 0);
      expect(commandCount(art)).toBe(counted);
      most = Math.max(most, counted);
    }
    expect(most).toBeLessThan(COMMAND_BUDGET);
  });

  it('keeps to a handful of layers', () => {
    for (const { art } of everyDrawing(key)) expect(art.layers.length).toBeLessThanOrEqual(9);
  });

  it('writes clean path data that stays near its box', () => {
    for (const { art } of everyDrawing(key)) {
      expect(art.box).toEqual([-50, -50, 100, 100]);
      for (const layer of art.layers) {
        expect(layer.d).not.toMatch(/NaN|Infinity|undefined|e[+-]?\d/);
        for (const segment of segments(layer.d)) {
          const coordinates = segment.letter === 'A' ? segment.values.slice(5) : segment.values;
          for (const value of coordinates) expect(Math.abs(value)).toBeLessThan(140);
        }
        // Shadows and runners may leave the box, but not by much.
        expect(reach(layer.d)).toBeLessThan(80);
      }
    }
  });

  it('fills most of its box when mature and stays small as a seed', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      expect(plantReach(glyph.draw(3, glyph.typicalCm, seed))).toBeGreaterThan(36);
      expect(plantReach(glyph.draw(3, glyph.typicalCm, seed))).toBeLessThan(72);
      // Broadcast crops are a patch from the start; everything else begins as a dot.
      if (key !== 'green-manure') {
        expect(plantReach(glyph.draw(0, glyph.typicalCm, seed))).toBeLessThan(20);
      }
    }
  });

  it('uses more than one tone once it has leaves, one of which stands out from every soil', () => {
    const standsOut = new Set<string>([...DEEP_TONES, ...PALE_TONES]);
    for (const { stage, art } of everyDrawing(key)) {
      if (stage < 2) continue;
      const tones = new Set(paints(art).filter((paint) => paint !== 'shadow'));
      expect(tones.size).toBeGreaterThanOrEqual(2);
      expect([...tones].some((tone) => standsOut.has(tone))).toBe(true);
    }
  });

  it('lays what is on the ground first, and says how much of the drawing that is', () => {
    for (const { stage, art } of everyDrawing(key)) {
      const { groundLayers = -1 } = art;
      expect(Number.isInteger(groundLayers)).toBe(true);
      expect(groundLayers).toBeGreaterThanOrEqual(0);
      expect(groundLayers).toBeLessThanOrEqual(art.layers.length);
      const { ground, standing } = splitArt(art);
      expect([...ground.layers, ...standing.layers]).toEqual(art.layers);
      // The plant itself never starts with a shadow: that would land on its neighbour's leaves.
      expect(paints(standing)[0]).not.toBe('shadow');
      // From the seedling on, something stands above the ground.
      if (stage >= 1) expect(standing.layers.length).toBeGreaterThan(0);
    }
  });

  it('uses the crop colour at the last stage', () => {
    for (const seed of SEEDS.slice(0, 6)) {
      expect(paints(glyph.draw(4, glyph.typicalCm, seed))).toContain('accent');
    }
  });

  it('writes markup with no filters and no colours of its own', () => {
    for (const stage of STAGES) {
      const markup = artMarkup(glyph.draw(stage, glyph.typicalCm, 5, '#abcdef'));
      expect(markup).not.toMatch(/filter|url\(/);
      const colours = [...markup.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
      for (const colour of colours) {
        expect(colour).toMatch(
          /^(none|var\(--(art|map)-[a-z-]+\)|color-mix\(in srgb, #101812 var\(--art-dim, 0%\), #abcdef\))$/,
        );
      }
    }
  });
});

describe('ground and plant', () => {
  it('puts the potato ridge on the ground in solid soil, so that a row joins into one', () => {
    for (const stage of [1, 2, 3, 4] as Stage[]) {
      const { ground } = splitArt(drawGlyph('potato', stage, 50, 9));
      expect(paints(ground)).toEqual(['earth', 'shadow']);
      expect(ground.layers[0]?.alpha).toBeUndefined();
    }
  });

  it('puts the carpet of a green manure on the ground, so that patches join into one cover', () => {
    for (const stage of [3, 4] as Stage[]) {
      const { ground, standing } = splitArt(drawGlyph('green-manure', stage, 50, 9));
      expect(paints(ground)).toEqual(['leafDeep']);
      expect(ground.layers[0]?.alpha).toBeUndefined();
      expect(standing.layers.length).toBeGreaterThan(1);
    }
  });

  it('keeps a seed patch and its shadow under the seedling', () => {
    expect(splitArt(drawGlyph('legume-bush', 0, 30, 9)).ground.layers).toHaveLength(1);
    expect(paints(splitArt(drawGlyph('brassica', 3, 60, 9)).ground)).toEqual(['shadow']);
  });
});

describe('drawGlyph', () => {
  it('draws by key', () => {
    expect(drawGlyph('leek', 3, 20, 9)).toEqual(glyphFor('leek').draw(3, 20, 9));
  });

  it('carries the crop colour with the drawing', () => {
    expect(drawGlyph('root', 4, 15, 1, '#e8792b').accent).toBe('#e8792b');
    expect(drawGlyph('root', 4, 15, 1).accent).toBeUndefined();
    expect(drawGlyph('root', 4, 15, 1).accentFallback).toBe('orange');
  });

  it('draws boldly for small plants and finely for large ones, unless told otherwise', () => {
    expect(weightOf(12)).toBe('small');
    expect(weightOf(45)).toBe('medium');
    expect(weightOf(100)).toBe('large');
    expect(drawGlyph('beet', 3, 12, 4)).toEqual(drawGlyph('beet', 3, 12, 4, undefined, 'small'));
    expect(drawGlyph('beet', 3, 12, 4)).not.toEqual(
      drawGlyph('beet', 3, 12, 4, undefined, 'large'),
    );
  });
});
