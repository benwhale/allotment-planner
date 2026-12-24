/**
 * The art style: the one palette, set of line weights and light direction that every drawing in
 * `src/art` uses (docs/02-design.md §5.2, "Living Plot"). A test asserts that nothing is drawn with
 * a colour, line weight or opacity from anywhere else.
 *
 * Colours reach the page as CSS custom properties, so a change of theme restyles the map without
 * redrawing it. `artCss()` writes those properties; `paintHex()` gives plain values for anything
 * that cannot read them (a canvas, or a texture tile drawn as an image).
 */

export type Theme = 'light' | 'dark' | 'sun';
export const THEMES: readonly Theme[] = ['light', 'dark', 'sun'];

/** Our own colours, as painted in daylight. Dark-theme values are derived below. */
export const ART = {
  // Foliage, from deep shade to pale new growth.
  leafDeep: '#3a7746',
  leaf: '#4c9150',
  leafBright: '#72b358',
  leafLime: '#abd273',
  leafPale: '#d6e8aa',
  // Glaucous blue-greens: brassicas, alliums, leeks.
  sageDeep: '#3f7566',
  sage: '#629b88',
  sageLight: '#a3ccb8',
  silver: '#cfe0d2',
  // Yellow-greens and dry tones: sweetcorn, autumn, straw.
  oliveDeep: '#5c6e31',
  olive: '#8b9c46',
  straw: '#dcc079',
  strawLight: '#efe0a9',
  cream: '#f4e9c8',
  // Flowers, fruit and roots.
  yellow: '#ecc640',
  orange: '#e0842c',
  rust: '#b3592a',
  red: '#cb3f37',
  redDeep: '#8e2a2d',
  rhubarb: '#b8334b',
  pink: '#efb3c1',
  blossom: '#fbeaec',
  beet: '#a23a5a',
  purple: '#7b4b94',
  purpleDeep: '#4d2e62',
  berry: '#3f416e',
  blue: '#6a7fc4',
  // Earth and wood.
  earthDeep: '#3b2618',
  earth: '#7a563b',
  earthLight: '#a98563',
  woodDeep: '#5e4529',
  woodLight: '#bf9b67',
  // Stone, metal, plastic.
  stoneLight: '#dcd7ca',
  stoneDeep: '#8a8678',
  slate: '#5f6c6f',
  slateDeep: '#3a4448',
  pitch: '#232b27',
  white: '#fffdf8',
  // Water and glass.
  waterDeep: '#1f5f8f',
  water: '#3f86bb',
  waterLight: '#9ccae6',
  glass: '#cfe6ea',
  // Every shadow a plant casts is this one colour at one of the ALPHA steps. It is lighter than
  // `--map-shadow`, for the reasons in docs/02-design.md §5.2.
  shadow: '#1f140a',
} as const;
export type ArtColour = keyof typeof ART;

/**
 * The tones that stand out from every soil by lightness alone: the deep ones are darker than dry
 * soil and lighter than wet, and the pale ones are lighter than both. The mid tones between them
 * (`leaf`, `sage`, `olive`) match dry soil almost exactly, and brown against green is the pair
 * that colour-blind eyes confuse. So every plant is drawn with at least one of these, and a test
 * holds each glyph to it.
 */
export const DEEP_TONES = ['leafDeep', 'sageDeep', 'oliveDeep'] as const satisfies ArtColour[];
export const PALE_TONES = [
  'leafLime',
  'leafPale',
  'sageLight',
  'silver',
  'straw',
  'strawLight',
  'cream',
  'white',
] as const satisfies ArtColour[];

/**
 * Map fills that belong to the design tokens (`src/ui/tokens.css`). The art reads them through
 * their custom properties and never redefines them; the values here are copies for `paintHex()`,
 * and a test keeps them equal to the tokens.
 */
export const TOKEN = {
  soil: { light: '#6b4a33', dark: '#553b29', sun: '#5c3d28' },
  soilWet: { light: '#4a3223', dark: '#38261a', sun: '#38241a' },
  soilDry: { light: '#a07d5e', dark: '#80644b', sun: '#a98260' },
  soilManured: { light: '#553726', dark: '#432b1e', sun: '#452a1b' },
  grass: { light: '#9dbf7a', dark: '#4e6b42', sun: '#b4d98c' },
  grassShade: { light: '#86ac66', dark: '#415b37', sun: '#98c072' },
  woodchip: { light: '#c9a46b', dark: '#86704b', sun: '#dcb573' },
  gravel: { light: '#b9b5a9', dark: '#76746c', sun: '#cfcbc0' },
  paving: { light: '#c8c2b4', dark: '#7f7b72', sun: '#dcd7ca' },
  fabric: { light: '#373e41', dark: '#232a2c', sun: '#2a3033' },
  timber: { light: '#8a6a45', dark: '#6b5236', sun: '#6f5130' },
  hedge: { light: '#3e6b3a', dark: '#2a4a29', sun: '#2a5526' },
  canopy: { light: '#5e9a55', dark: '#47783f', sun: '#4a8a40' },
  // The ink line round built things, and the white of the plates that names sit on. A cover over
  // a bed and the frame of a greenhouse are drawn in the plate colour.
  key: { light: '#0e1a14', dark: '#0b0f0d', sun: '#000000' },
  plate: { light: '#ffffff', dark: '#eef3ee', sun: '#ffffff' },
} as const satisfies Record<string, Record<Theme, string>>;
export type TokenColour = keyof typeof TOKEN;

/** What a shape may be painted with. `accent` is the crop's own colour, passed to `draw`. */
export type Paint = ArtColour | TokenColour | 'accent';

/**
 * Line weights, in the units of the drawing: hundredths of a glyph's width, or centimetres for
 * textures and structures.
 */
export const STROKE = { hair: 1.5, fine: 2.5, light: 4, mid: 6, bold: 9, heavy: 13 } as const;
export type StrokeName = keyof typeof STROKE;
export type StrokeWidth = (typeof STROKE)[StrokeName];
export const STROKE_NAMES = Object.keys(STROKE) as StrokeName[];

/**
 * Dash patterns, as dash then gap. A wide dashed stroke draws a row of bars across its path, which
 * is how fern fronds and cut leaves are made from two commands.
 */
export const DASH = {
  /** The fine side-leaves of a fern frond. */
  pinnae: [1.8, 2.6],
  /** The lobes of a deeply cut leaf. */
  lobes: [4.5, 3.5],
  /** A dashed outline, such as the ring round a tree's roots. */
  stitch: [9, 7],
} as const;
export type DashName = keyof typeof DASH;
export type Dash = (typeof DASH)[DashName];

/**
 * Opacity steps. Canopies and glass are see-through. A plant's shadow is `soft`, or `ghost` under
 * an open one.
 */
export const ALPHA = { ghost: 0.12, soft: 0.22, veil: 0.42, most: 0.7, full: 1 } as const;
export type AlphaName = keyof typeof ALPHA;
export type Alpha = (typeof ALPHA)[AlphaName];

/**
 * One sun for the whole map, high in the north-west of the screen. Shadows fall along this unit
 * vector (x right, y down), and the side of a plant or roof that faces against it is the lit side.
 */
export const SUN = { x: 0.6, y: 0.8 } as const;

/**
 * The key line of docs/02-design.md §5.2: how wide it is on screen, at every zoom. On a page the
 * `art-key` class makes it half as thick again in Bright sun, as `--stroke` is.
 */
export const KEY_PX = 1.2;
export const KEY_CLASS = 'art-key';

/** How far a shadow falls from something this tall, in the same units as the height. */
export function shadowReach(height: number): number {
  return height * 0.22;
}

// ── Themes ───────────────────────────────────────────────────────────────────

const NIGHT = '#101812';
/** How far the dark theme takes every colour towards night. */
const DIM = 0.24;

function channels(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: readonly number[]): string {
  return `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

/** A straight mix of two colours: 0 gives `a`, 1 gives `b`. */
export function mix(a: string, b: string, amount: number): string {
  const [x, y] = [channels(a), channels(b)];
  return toHex(x.map((c, i) => c + ((y[i] ?? c) - c) * amount));
}

/** The dark theme dims the art towards night, a little less than the ground beneath it. */
function forTheme(hex: string, theme: Theme): string {
  return theme === 'dark' ? mix(hex, NIGHT, DIM) : hex;
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#abc` as `#aabbcc`. */
function longHex(hex: string): string {
  return hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
}

const isToken = (paint: string): paint is TokenColour => Object.hasOwn(TOKEN, paint);
const isArt = (paint: string): paint is ArtColour => Object.hasOwn(ART, paint);

/** True for every name `Paint` allows. */
export function isPaint(value: string): value is Paint {
  return value === 'accent' || isToken(value) || isArt(value);
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** The custom property behind a paint: `--art-leaf-deep`, or the token `--map-soil-wet`. */
export function paintVar(paint: Exclude<Paint, 'accent'>): string {
  return `--${isToken(paint) ? 'map' : 'art'}-${kebab(paint)}`;
}

/**
 * A paint as a CSS value. `accent` is the crop's colour if it has one; without it the drawing's
 * own fallback is used. A crop's colour is given as it looks in daylight, so it is dimmed with the
 * rest of the art in the dark theme: `--art-dim` says by how much.
 */
export function paintCss(paint: Paint, accent?: string, fallback: ArtColour = 'leafLime'): string {
  if (paint !== 'accent') return `var(${paintVar(paint)})`;
  if (accent === undefined) return `var(${paintVar(fallback)})`;
  return `color-mix(in srgb, ${NIGHT} var(--art-dim, 0%), ${accent})`;
}

/**
 * A paint as a plain colour for one theme, for canvases and image tiles. A crop's colour is
 * dimmed for the dark theme when it is written as `#rgb` or `#rrggbb`, as `Crop.colour` is; any
 * other form is passed on as it is.
 */
export function paintHex(
  paint: Paint,
  theme: Theme,
  accent?: string,
  fallback: ArtColour = 'leafLime',
): string {
  if (paint === 'accent') {
    if (accent === undefined) return forTheme(ART[fallback], theme);
    return HEX.test(accent) ? forTheme(longHex(accent), theme) : accent;
  }
  return isToken(paint) ? TOKEN[paint][theme] : forTheme(ART[paint], theme);
}

/**
 * The square of soil that a plant stands on when it is shown away from the map: the crop tile of
 * docs/02-design.md §5.3, for lists and crop pages. The drawings are made to be seen on soil, and
 * the tile trims a shadow that would otherwise spill over its neighbours. It has square corners, as
 * a bed has, and no outline.
 */
export const SOIL_TILE = {
  background: paintCss('soil'),
  overflow: 'hidden',
} as const;

/** The style sheet that defines every `--art-*` property for the three themes. */
export function artCss(): string {
  const block = (theme: Theme) =>
    [
      `--art-dim:${theme === 'dark' ? DIM * 100 : 0}%`,
      ...(Object.keys(ART) as ArtColour[]).map(
        (name) => `${paintVar(name)}:${forTheme(ART[name], theme)}`,
      ),
    ].join(';');
  const key = `.${KEY_CLASS}{stroke-width:calc(var(--stroke,2px)*${KEY_PX / 2})}`;
  return `:root,[data-theme="light"],[data-theme="sun"]{${block('light')}}[data-theme="dark"]{${block('dark')}}${key}`;
}
