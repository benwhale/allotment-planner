/**
 * What every plant glyph shares: the five growth stages, the brush a glyph paints with, and the
 * rules that keep them one family (a single sun, shared line weights, a small command budget).
 *
 * A glyph is drawn in a box 100 units across with the plant at its centre, seen from above. The
 * box is the plant's full spread when grown, at every stage, so a `<use>` of the symbol at
 * `sizeCm` wide is to scale. Young stages are drawn small inside the same box, so swapping one
 * stage for the next reads as growth: the stage does the growing, never the size.
 */
import type { Crop, GlyphKey } from '@/domain/types';
import {
  type AlphaName,
  type ArtColour,
  type Paint,
  STROKE_NAMES,
  type StrokeName,
  SUN,
} from '../style';
import { type Art, Canvas, type Layer } from './art';
import type { Pen } from './pen';
import { type Rng, rng } from './rng';

/** 0 seed, 1 seedling, 2 young plant, 3 mature, 4 the last stage (see `LastStage`). */
export type Stage = 0 | 1 | 2 | 3 | 4;
export const STAGES: readonly Stage[] = [0, 1, 2, 3, 4];

/**
 * What a glyph's fifth stage shows, because it is not the same thing for every crop:
 * - `ready`: the crop at its best, to pick now. Fruit has coloured, pods hang, a bulb has swollen
 *   and its tops have fallen.
 * - `over`: past its best. A lettuce has bolted, a herb is in flower, the asparagus fern has
 *   yellowed. Draw it only once the plant has run to seed or is dying back.
 *
 * `stageToDraw` says which stage shows a crop that is being picked.
 */
export type LastStage = 'ready' | 'over';

/** How a crop is harvested: once, picked over, cut and come again, to store, or as needed. */
export type HarvestStyle = Crop['harvest']['style'];

const STAGE_NAMES = ['Seed', 'Seedling', 'Young', 'Mature'] as const;

/** What a stage is called, for captions and spoken names. The fifth depends on the plant. */
export function stageName(stage: Stage, lastStage: LastStage): string {
  if (stage === 4) return lastStage === 'ready' ? 'Ready' : 'Gone over';
  return STAGE_NAMES[stage];
}

/**
 * How big the plant is on the ground, which decides how it is drawn. Small plants get fewer,
 * bolder marks so they still read when a row of them is a few pixels high; large ones get finer
 * lines and more leaves.
 */
export type Weight = 'small' | 'medium' | 'large';

export function weightOf(sizeCm: number): Weight {
  if (sizeCm < 25) return 'small';
  return sizeCm < 70 ? 'medium' : 'large';
}

/** How boldly to draw a picture that is not to scale and will be this many CSS pixels across. */
export function weightForPixels(px: number): Weight {
  if (px < 28) return 'small';
  return px < 80 ? 'medium' : 'large';
}

/** A glyph must stay under this many path commands (docs/04-build-plan.md, A1). */
export const COMMAND_BUDGET = 40;

/** Half the width of the box a glyph is drawn in. */
export const R = 50;

const SUN_ANGLE = (Math.atan2(SUN.y, SUN.x) * 180) / Math.PI;

export class Brush extends Canvas {
  readonly rand: Rng;
  readonly weight: Weight;
  /** A turn for the whole plant, so that neighbours do not line up. */
  readonly turn: number;
  private readonly groundMarks = new Set<Layer>();

  constructor(
    readonly stage: Stage,
    readonly sizeCm: number,
    seed: number,
    key: string,
    weight: Weight = weightOf(sizeCm),
  ) {
    super();
    this.rand = rng(seed, key);
    this.weight = weight;
    this.turn = this.rand.range(0, 360);
  }

  /** One of three values, by the plant's size. */
  by<T>(small: T, medium: T, large: T): T {
    return { small, medium, large }[this.weight];
  }

  /** A line weight a step heavier for small plants and a step lighter for large ones. */
  w(name: StrokeName): StrokeName {
    const shifted = STROKE_NAMES.indexOf(name) + this.by(1, 0, -1);
    return STROKE_NAMES[Math.min(Math.max(shifted, 0), STROKE_NAMES.length - 1)] ?? name;
  }

  /** How squarely something pointing this way faces the sun: 1 towards it, -1 away. */
  facing(angleDeg: number): number {
    return -Math.cos(((angleDeg - SUN_ANGLE) * Math.PI) / 180);
  }

  /**
   * Whether a leaf pointing this way catches the light. The sun is high, so rather more than half
   * of a plant is lit; only the leaves on its far side are in shade.
   */
  lit = (angleDeg: number): boolean => this.facing(angleDeg) > -0.25;

  /**
   * The shadow the plant casts on the soil. `tall` (0 to 1) throws it further and stretches it,
   * which is how a top-down drawing says that something stands high. An open, spiky plant casts
   * a `ghost` of a shadow; a solid one casts a `soft` one.
   */
  shadow(r: number, tall = 0, alpha: 'soft' | 'ghost' = 'soft', cx = 0, cy = 0): this {
    const reach = 2.5 + r * 0.08 + tall * 7;
    return this.fill(
      'shadow',
      (p) => p.ellipse(cx + SUN.x * reach, cy + SUN.y * reach, r * (1 + tall * 0.25), r, SUN_ANGLE),
      alpha,
    );
  }

  /**
   * Something that lies flat on the ground: a mound, a ridge, a patch of disturbed earth, a
   * carpet of low leaves. Paint these before the plant. They and the shadows that come first are
   * the drawing's ground layers, which the map draws for every plant before any plant.
   */
  ground(paint: Paint, draw: (pen: Pen) => void, alpha: AlphaName = 'full'): this {
    this.fill(paint, draw, alpha);
    const layer = this.layers[this.layers.length - 1];
    if (layer) this.groundMarks.add(layer);
    return this;
  }

  /** How many of the first layers lie on the ground: up to the first that stands above it. */
  get groundLayers(): number {
    const first = this.layers.findIndex(
      (layer) => (layer.fill ?? layer.stroke) !== 'shadow' && !this.groundMarks.has(layer),
    );
    return first === -1 ? this.layers.length : first;
  }

  /** The first pair of seed leaves, with their small shadow. */
  seedLeaves(paint: Paint, length: number, width: number): this {
    return this.shadow(length * 0.6).fill(paint, (p) => {
      p.spoon(0, 0, this.turn, length, width);
      p.spoon(0, 0, this.turn + 180, length, width);
    });
  }

  /** The long thin shadow of a cane or stem: a top-down drawing's way of saying "this is tall". */
  caneShadow(length = 30): this {
    return this.stroke(
      'shadow',
      this.w('light'),
      (p) => p.line(0, 0, SUN.x * length, SUN.y * length),
      'soft',
    );
  }

  /** The top of a cane or stake, seen end on. Draw it last so that it sits above the leaves. */
  caneTop(): this {
    return this.stroke('woodDeep', this.w('mid'), (p) => p.dot(0, 0)).stroke(
      'woodLight',
      this.w('fine'),
      (p) => p.dot(-0.6, -0.8),
    );
  }

  /** Angles for `count` things spread round the plant, each nudged off the even spacing. */
  spread(count: number, jitterDeg = 8, offsetDeg = 0): number[] {
    return Array.from(
      { length: count },
      (_, i) => this.turn + offsetDeg + (360 / count) * i + this.rand.around(0, jitterDeg),
    );
  }

  /**
   * The seed stage that most glyphs share: a patch of disturbed soil with what was put in it.
   * `seed` is one large seed, `seeds` a pinch of fine seed, `set` a bulb with its tip showing,
   * `tuber` a seed potato, `crown` a dormant crown with buds, `whip` a bare stem with a stake.
   */
  sown(kind: 'seed' | 'seeds' | 'set' | 'tuber' | 'crown' | 'whip'): this {
    const dab = this.w('light');
    this.ground(
      'earthDeep',
      (p) => p.blob(0, 0, kind === 'seeds' ? 13 : 11, 6, 0.14, this.rand),
      'veil',
    );
    switch (kind) {
      case 'seed':
        return this.stroke('strawLight', this.w('mid'), (p) => p.dot(0, 0));
      case 'seeds':
        return this.stroke('strawLight', dab, (p) => {
          for (const a of this.spread(4, 30)) p.dot(...polarOf(a, this.rand.range(2, 7)));
        });
      case 'set':
        return this.fill('straw', (p) => p.spoon(0, 4.5, -90, 9, 6.5)).stroke(
          'leafLime',
          dab,
          (p) => p.dot(0, -3.5),
        );
      case 'tuber':
        return this.fill('straw', (p) => p.ellipse(0, 0, 7.5, 5.5, this.turn)).stroke(
          'purple',
          this.w('fine'),
          (p) => {
            for (const a of this.spread(3, 40)) p.dot(...polarOf(a, 3));
          },
        );
      case 'crown':
        return this.fill('woodDeep', (p) => p.blob(0, 0, 8, 5, 0.25, this.rand)).stroke(
          'rhubarb',
          dab,
          (p) => {
            for (const a of this.spread(3, 30)) p.dot(...polarOf(a, 3.5));
          },
        );
      case 'whip':
        return this.stroke('woodDeep', this.w('light'), (p) => {
          for (const a of this.spread(3, 25)) p.ray(0, 0, a, this.rand.range(7, 11));
        }).stroke('woodLight', this.w('mid'), (p) => p.dot(0, 0));
    }
  }
}

function polarOf(angleDeg: number, distance: number): [number, number] {
  const a = (angleDeg * Math.PI) / 180;
  return [Math.cos(a) * distance, Math.sin(a) * distance];
}

export interface GlyphDef {
  key: GlyphKey;
  /** What the archetype is called in the gallery. */
  name: string;
  /** Crops that use it, for the gallery. */
  examples: string;
  /** The accent colour when the crop gives none. */
  accent: ArtColour;
  /** A usual full spread, for galleries and list icons. */
  typicalCm: number;
  /**
   * A usual distance between plants in a row, which is often less than the spread, for the
   * gallery's sample beds. 0 for a crop that is sown broadcast and has no rows.
   */
  rowCm: number;
  /** What the fifth stage shows: the crop ready to pick, or past it. */
  lastStage: LastStage;
  /**
   * The stage that shows the plant while it is being picked, where that is not the fifth. If only
   * some of the crops that share the glyph are picked so early, it goes by how they are harvested.
   * `stageToDraw` reads it.
   */
  picked?: Stage | Partial<Record<HarvestStyle, Stage>>;
  paint(brush: Brush): void;
}

export interface Glyph extends Omit<GlyphDef, 'paint'> {
  /**
   * Draws the plant from above at one growth stage.
   * @param stage 0 seed, 1 seedling, 2 young, 3 mature, 4 ready or over (see `lastStage`)
   * @param sizeCm the plant's full spread when grown, whatever the stage: the drawing's box is
   *   this wide on the map, and young stages are drawn small inside it
   * @param seed the planting's seed; the same seed always gives the same drawing
   * @param accent the crop's colour (`Crop.colour`), used for fruit, flowers, roots and ribs
   * @param weight how boldly to draw. Left out, it follows `sizeCm`, which suits the map. A
   *   picture that is not to scale (an icon, a crop page) should say how big it will appear.
   */
  draw(stage: Stage, sizeCm: number, seed: number, accent?: string, weight?: Weight): Art;
}

export function defineGlyph(def: GlyphDef): Glyph {
  const { paint, ...about } = def;
  return {
    ...about,
    draw(stage, sizeCm, seed, accent, weight) {
      const brush = new Brush(stage, sizeCm, seed, def.key, weight);
      paint(brush);
      return {
        box: [-R, -R, R * 2, R * 2],
        layers: brush.layers,
        ...(accent === undefined ? {} : { accent }),
        accentFallback: def.accent,
        groundLayers: brush.groundLayers,
      };
    },
  };
}
